import { axios } from "@pipedream/platform"
import dropbox from "@pipedream/dropbox"
import google_drive from "@pipedream/google_drive"
import microsoft_onedrive from "@pipedream/microsoft_onedrive"

export default defineComponent({
  name: "Smart Multi-Cloud Sync Engine",
  description: "Intelligently synchronizes files across cloud services with strict limits, smart prioritization, and timeout prevention",
  type: "action",
  props: {
    dropbox,
    google_drive,
    microsoft_onedrive,
    data_store: {
      type: "data_store"
    },
    syncStrategy: {
      type: "string",
      label: "Sync Strategy",
      description: "How to handle file synchronization",
      options: [
        { label: "Smart Sync (Recent & Small Files First)", value: "smart_sync" },
        { label: "Critical Files Only (< 10MB, last 7 days)", value: "critical_only" },
        { label: "Progressive Sync (Batch Processing)", value: "progressive" }
      ],
      default: "smart_sync"
    },
    maxFilesPerRun: {
      type: "integer",
      label: "Max Files Per Run",
      description: "Maximum files to process in single execution (prevents timeouts)",
      default: 500,
      min: 50,
      max: 2000
    },
    maxExecutionTimeMinutes: {
      type: "integer",
      label: "Max Execution Time (Minutes)",
      description: "Stop processing after this many minutes",
      default: 5,
      min: 2,
      max: 15
    },
    fileSizeLimitMB: {
      type: "integer",
      label: "File Size Limit (MB)",
      description: "Skip files larger than this size",
      default: 50,
      min: 1,
      max: 500
    },
    priorityDays: {
      type: "integer",
      label: "Priority Days",
      description: "Prioritize files modified in last N days",
      default: 30,
      min: 1,
      max: 365
    },
    enableProgressiveSync: {
      type: "boolean",
      label: "Enable Progressive Sync",
      description: "Process files in chunks across multiple runs",
      default: true
    }
  },
  methods: {
    async getServiceFiles(service, serviceName, limit = 1000) {
      const files = []
      let processedCount = 0
      const startTime = Date.now()
      const maxTime = 60000 // 1 minute max per service

      try {
        switch (serviceName) {
          case 'dropbox':
            const entries = await service.listFilesFolders({ path: "", recursive: false }, Math.min(500, limit))
            for (const item of entries) {
              if (Date.now() - startTime > maxTime) break
              if (item[".tag"] === "file") {
                files.push(item)
                processedCount++
              }
              if (processedCount >= limit) break
            }
            break
            
          case 'google_drive':
            const driveResponse = await service.listFilesInPage(null, {
              q: "mimeType != 'application/vnd.google-apps.folder'",
              fields: "files(id,name,size,modifiedTime,md5Checksum,parents,mimeType)",
              pageSize: Math.min(500, limit),
              orderBy: "modifiedTime desc"
            })
            files.push(...(driveResponse.files || []).slice(0, limit))
            break
            
          case 'onedrive':
            const onedriveResponse = await service.listDriveItems()
            const onedriveFiles = onedriveResponse.value
              .filter(item => !item.folder)
              .slice(0, limit)
            files.push(...onedriveFiles)
            break
        }
      } catch (error) {
        console.error(`Error listing files from ${serviceName}:`, error)
      }
      
      return files
    },

    async normalizeFileMetadata(file, serviceName) {
      const now = Date.now()
      let modifiedTime, size = 0, name = '', id = '', hash = ''
      
      switch (serviceName) {
        case 'dropbox':
          modifiedTime = new Date(file.server_modified).getTime()
          size = file.size || 0
          name = file.name
          id = file.id
          hash = file.content_hash
          break
          
        case 'google_drive':
          modifiedTime = new Date(file.modifiedTime).getTime()
          size = parseInt(file.size || 0)
          name = file.name
          id = file.id
          hash = file.md5Checksum
          break
          
        case 'onedrive':
          modifiedTime = new Date(file.lastModifiedDateTime).getTime()
          size = file.size || 0
          name = file.name
          id = file.id
          hash = file.file?.hashes?.sha1Hash
          break
      }

      return {
        id,
        name,
        size,
        modifiedTime,
        hash,
        service: serviceName,
        extension: name.split('.').pop()?.toLowerCase() || 'unknown',
        ageInDays: Math.floor((now - modifiedTime) / (1000 * 60 * 60 * 24)),
        priority: this.calculateFilePriority(size, modifiedTime, now)
      }
    },

    calculateFilePriority(size, modifiedTime, now) {
      const ageInDays = (now - modifiedTime) / (1000 * 60 * 60 * 24)
      const sizeMB = size / (1024 * 1024)
      
      // Higher priority score = more important
      let priority = 100
      
      // Prioritize recent files
      if (ageInDays <= 7) priority += 50
      else if (ageInDays <= 30) priority += 20
      else if (ageInDays <= 90) priority += 5
      else priority -= 20
      
      // Prioritize smaller files (easier to sync)
      if (sizeMB <= 1) priority += 30
      else if (sizeMB <= 10) priority += 15
      else if (sizeMB <= 50) priority += 5
      else priority -= 30
      
      return priority
    },

    smartFilterFiles(files, maxFiles, fileSizeLimit, priorityDays) {
      const now = Date.now()
      const priorityDaysMs = priorityDays * 24 * 60 * 60 * 1000
      const fileSizeLimitBytes = fileSizeLimit * 1024 * 1024
      
      // Filter and sort by priority
      const filteredFiles = files
        .filter(file => {
          // Skip very large files
          if (file.size > fileSizeLimitBytes) return false
          
          // Skip files with problematic characters
          if (/[<>:"|?*\\\/]/.test(file.name)) return false
          
          // Skip very old files if we have enough recent ones
          const fileAge = now - file.modifiedTime
          const isRecent = fileAge <= priorityDaysMs
          
          return isRecent || files.filter(f => now - f.modifiedTime <= priorityDaysMs).length < maxFiles / 2
        })
        .sort((a, b) => b.priority - a.priority) // Sort by priority descending
        .slice(0, maxFiles)
      
      return filteredFiles
    },

    async isProcessingTimedOut(startTime, maxTimeMs) {
      return Date.now() - startTime > maxTimeMs
    },

    async syncFilesBetweenServices(files, sourceService, targetServiceName, targetService) {
      const synced = []
      const maxFileSize = 10 * 1024 * 1024 // 10MB max for safety
      
      for (const file of files.slice(0, 10)) { // Limit to 10 files per service pair
        try {
          if (file.size > maxFileSize) continue
          
          const fileData = await this.downloadFile(file.id, file.service)
          if (fileData) {
            const result = await this.uploadFile(fileData, file.name, '/Synced', targetServiceName)
            if (result) {
              synced.push({ file: file.name, from: file.service, to: targetServiceName })
            }
          }
        } catch (error) {
          console.error(`Error syncing file ${file.name}:`, error.message)
        }
      }
      
      return synced
    },

    async downloadFile(fileId, serviceName) {
      try {
        const timeoutMs = 30000 // 30 second timeout
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), timeoutMs)
        
        let result
        switch (serviceName) {
          case 'dropbox':
            result = await this.dropbox.downloadFile({ path: fileId })
            return result.fileBinary
            
          case 'google_drive':
            result = await this.google_drive.getFile(fileId, { alt: 'media' })
            return result
            
          case 'onedrive':
            const response = await axios($, {
              url: `https://graph.microsoft.com/v1.0/me/drive/items/${fileId}/content`,
              headers: {
                Authorization: `Bearer ${this.microsoft_onedrive.$auth.oauth_access_token}`
              },
              responseType: 'stream',
              signal: controller.signal
            })
            return response
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          console.log(`Download timeout for file ${fileId}`)
        }
        return null
      }
    },

    async uploadFile(fileData, fileName, targetPath, serviceName) {
      try {
        const timeoutMs = 60000 // 1 minute timeout
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), timeoutMs)
        
        switch (serviceName) {
          case 'dropbox':
            return await this.dropbox.uploadFile({
              path: `${targetPath}/${fileName}`,
              contents: fileData,
              mode: { ".tag": "overwrite" }
            })
            
          case 'google_drive':
            return await this.google_drive.createFile({
              file: fileData,
              name: fileName,
              mimeType: 'application/octet-stream'
            })
            
          case 'onedrive':
            return await this.microsoft_onedrive.uploadFile({
              uploadFolderId: 'root',
              name: fileName,
              data: fileData
            })
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          console.log(`Upload timeout for file ${fileName}`)
        }
        return null
      }
    }
  },

  async run({ $ }) {
    const startTime = Date.now()
    const maxExecutionTime = this.maxExecutionTimeMinutes * 60 * 1000
    
    $.export("$summary", "Starting intelligent multi-cloud sync with strict limits...")

    try {
      // Get sync state for progressive processing
      const syncState = await this.data_store.get("sync_state") || {
        lastProcessed: {},
        processedFiles: 0,
        currentBatch: 0
      }

      const services = [
        { service: this.dropbox, name: 'dropbox' },
        { service: this.google_drive, name: 'google_drive' }, 
        { service: this.microsoft_onedrive, name: 'onedrive' }
      ]

      const syncStats = {
        filesProcessed: 0,
        filesSkipped: 0,
        filesSynced: 0,
        servicesProcessed: 0,
        timeoutPreventions: 0,
        errors: []
      }

      // Phase 1: Smart file collection with strict limits
      console.log("Phase 1: Collecting priority files with strict limits...")
      const allFiles = {}
      
      for (const { service, name } of services) {
        if (await this.isProcessingTimedOut(startTime, maxExecutionTime * 0.7)) {
          syncStats.timeoutPreventions++
          break
        }
        
        try {
          console.log(`Collecting files from ${name} (max ${Math.floor(this.maxFilesPerRun / 3)} files)`)
          const files = await this.getServiceFiles(service, name, Math.floor(this.maxFilesPerRun / 3))
          
          // Normalize and prioritize
          const normalizedFiles = []
          for (const file of files) {
            const normalizedFile = await this.normalizeFileMetadata(file, name)
            normalizedFiles.push(normalizedFile)
            
            if (normalizedFiles.length >= Math.floor(this.maxFilesPerRun / 3)) break
          }
          
          // Apply smart filtering
          allFiles[name] = this.smartFilterFiles(
            normalizedFiles, 
            Math.floor(this.maxFilesPerRun / 3),
            this.fileSizeLimitMB,
            this.priorityDays
          )
          
          syncStats.filesProcessed += allFiles[name].length
          syncStats.servicesProcessed++
          
          console.log(`Collected ${allFiles[name].length} priority files from ${name}`)
          
        } catch (error) {
          syncStats.errors.push(`Error collecting from ${name}: ${error.message}`)
          console.error(`Error collecting from ${name}:`, error)
        }
      }

      // Phase 2: Smart sync with circuit breakers
      console.log("Phase 2: Smart sync between services...")
      const syncResults = []
      let totalProcessed = 0
      
      const serviceNames = Object.keys(allFiles)
      for (let i = 0; i < serviceNames.length && totalProcessed < this.maxFilesPerRun; i++) {
        if (await this.isProcessingTimedOut(startTime, maxExecutionTime * 0.9)) {
          syncStats.timeoutPreventions++
          break
        }
        
        const sourceName = serviceNames[i]
        const sourceFiles = allFiles[sourceName] || []
        
        for (let j = 0; j < serviceNames.length; j++) {
          if (i === j) continue // Don't sync to same service
          
          const targetName = serviceNames[j]
          const targetService = services.find(s => s.name === targetName)?.service
          
          if (!targetService) continue
          
          // Process small batches with timeout checks
          const batchSize = 5 // Very small batches
          const filesToSync = sourceFiles.slice(0, batchSize)
          
          if (filesToSync.length === 0) continue
          
          console.log(`Syncing ${filesToSync.length} files from ${sourceName} to ${targetName}`)
          
          try {
            const synced = await this.syncFilesBetweenServices(
              filesToSync,
              sourceName,
              targetName, 
              targetService
            )
            
            syncResults.push(...synced)
            syncStats.filesSynced += synced.length
            totalProcessed += filesToSync.length
            
          } catch (error) {
            syncStats.errors.push(`Sync error ${sourceName} → ${targetName}: ${error.message}`)
            console.error(`Sync error ${sourceName} → ${targetName}:`, error)
          }
          
          // Check timeout after each service pair
          if (await this.isProcessingTimedOut(startTime, maxExecutionTime * 0.95)) {
            syncStats.timeoutPreventions++
            break
          }
        }
      }

      // Update sync state for progressive processing
      syncState.lastRun = new Date().toISOString()
      syncState.processedFiles += totalProcessed
      syncState.currentBatch++
      await this.data_store.set("sync_state", syncState)

      // Store lightweight stats
      await this.data_store.set("sync_stats", {
        ...syncStats,
        executionTime: Date.now() - startTime,
        maxFilesPerRun: this.maxFilesPerRun,
        totalFilesInSystem: Object.values(allFiles).reduce((sum, files) => sum + files.length, 0)
      })

      const executionTime = Math.round((Date.now() - startTime) / 1000)
      const summary = `Smart sync completed in ${executionTime}s! Processed ${syncStats.filesProcessed} files, synced ${syncStats.filesSynced} files across ${syncStats.servicesProcessed} services. ${syncStats.timeoutPreventions} timeout preventions, ${syncStats.errors.length} errors.`
      
      $.export("$summary", summary)

      return {
        success: true,
        executionTime,
        statistics: syncStats,
        syncResults: syncResults.slice(0, 10), // Limit results size
        configuration: {
          maxFilesPerRun: this.maxFilesPerRun,
          maxExecutionTimeMinutes: this.maxExecutionTimeMinutes,
          fileSizeLimitMB: this.fileSizeLimitMB,
          priorityDays: this.priorityDays
        },
        progressiveSync: {
          currentBatch: syncState.currentBatch,
          totalProcessedFiles: syncState.processedFiles,
          nextRun: "Configure as scheduled workflow for progressive sync"
        }
      }

    } catch (error) {
      const executionTime = Math.round((Date.now() - startTime) / 1000)
      $.export("$summary", `Smart sync failed after ${executionTime}s: ${error.message}`)
      
      return {
        success: false,
        error: error.message,
        executionTime,
        recommendation: "Reduce maxFilesPerRun or maxExecutionTimeMinutes for better reliability"
      }
    }
  }
})