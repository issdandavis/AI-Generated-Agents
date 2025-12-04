import google_drive from "@pipedream/google_drive"
import github from "@pipedream/github"
import dropbox from "@pipedream/dropbox"

export default defineComponent({
  name: "Smart File Aggregation System",
  description: "Automatically discovers and collects files from Google Drive, GitHub, and Dropbox, then uses AI to intelligently categorize and organize them into a comprehensive inventory.",
  type: "action",
  props: {
    google_drive,
    github,
    dropbox,
    data_store: { type: "data_store" },
    maxFilesPerService: {
      type: "integer",
      label: "Max Files Per Service",
      description: "Maximum number of files to process from each service",
      optional: true,
      default: 100,
      min: 1,
      max: 1000,
    },
    enableAiCategorization: {
      type: "boolean",
      label: "Enable AI Categorization",
      description: "Use AI to analyze and categorize file content",
      optional: true,
      default: true,
    },
    includeLargeFiles: {
      type: "boolean",
      label: "Include Large Files",
      description: "Include files larger than 10MB in the inventory",
      optional: true,
      default: false,
    },
    fileTypes: {
      type: "string[]",
      label: "File Types to Include",
      description: "Specific file types to include (leave empty for all types)",
      optional: true,
      options: [
        "documents", "images", "videos", "audio", "code", "spreadsheets", 
        "presentations", "pdfs", "archives", "text"
      ],
    },
  },
  async run({ $ }) {
    const inventory = {
      services: {},
      categories: {},
      summary: {
        totalFiles: 0,
        totalSize: 0,
        servicesScanned: 0,
        lastUpdated: new Date().toISOString(),
      },
      aiAnalysis: {
        enabled: this.enableAiCategorization,
        categorizedFiles: 0,
        insights: [],
      }
    };

    // Initialize service results
    inventory.services.googleDrive = { files: [], error: null, totalFiles: 0 };
    inventory.services.github = { files: [], error: null, totalFiles: 0 };
    inventory.services.dropbox = { files: [], error: null, totalFiles: 0 };

    // Check if we have cached data from previous runs
    const cachedInventory = await this.data_store.get("file_inventory");
    if (cachedInventory && this.shouldUseCachedData(cachedInventory)) {
      $.export("$summary", "Using cached file inventory data");
      return cachedInventory;
    }

    // Discover files from Google Drive
    try {
      $.export("status", "Scanning Google Drive...");
      const driveFiles = await this.discoverGoogleDriveFiles();
      inventory.services.googleDrive.files = driveFiles;
      inventory.services.googleDrive.totalFiles = driveFiles.length;
      inventory.summary.servicesScanned++;
    } catch (error) {
      inventory.services.googleDrive.error = error.message;
      console.error("Google Drive error:", error);
    }

    // Discover files from GitHub
    try {
      $.export("status", "Scanning GitHub repositories...");
      const githubFiles = await this.discoverGitHubFiles();
      inventory.services.github.files = githubFiles;
      inventory.services.github.totalFiles = githubFiles.length;
      inventory.summary.servicesScanned++;
    } catch (error) {
      inventory.services.github.error = error.message;
      console.error("GitHub error:", error);
    }

    // Discover files from Dropbox
    try {
      $.export("status", "Scanning Dropbox...");
      const dropboxFiles = await this.discoverDropboxFiles();
      inventory.services.dropbox.files = dropboxFiles;
      inventory.services.dropbox.totalFiles = dropboxFiles.length;
      inventory.summary.servicesScanned++;
    } catch (error) {
      inventory.services.dropbox.error = error.message;
      console.error("Dropbox error:", error);
    }

    // Aggregate all files
    const allFiles = [
      ...inventory.services.googleDrive.files,
      ...inventory.services.github.files,
      ...inventory.services.dropbox.files,
    ];

    // Filter files based on size constraints
    const filteredFiles = this.filterFilesBySize(allFiles);

    // Categorize files
    inventory.categories = await this.categorizeFiles(filteredFiles);
    
    // Calculate summary statistics
    inventory.summary.totalFiles = filteredFiles.length;
    inventory.summary.totalSize = filteredFiles.reduce((sum, file) => sum + (file.size || 0), 0);

    // AI-powered categorization and insights
    if (this.enableAiCategorization && filteredFiles.length > 0) {
      try {
        $.export("status", "Generating AI insights...");
        const aiInsights = await this.generateAiInsights(filteredFiles);
        inventory.aiAnalysis.insights = aiInsights;
        inventory.aiAnalysis.categorizedFiles = filteredFiles.length;
      } catch (error) {
        console.error("AI analysis error:", error);
        inventory.aiAnalysis.error = error.message;
      }
    }

    // Cache the results
    await this.data_store.set("file_inventory", inventory);
    await this.data_store.set("last_scan", Date.now());

    $.export("$summary", 
      `Successfully aggregated ${inventory.summary.totalFiles} files from ${inventory.summary.servicesScanned} services. ` +
      `Total size: ${this.formatBytes(inventory.summary.totalSize)}`
    );

    return inventory;
  },
  methods: {
    shouldUseCachedData(cachedData) {
      const oneHourAgo = Date.now() - (60 * 60 * 1000);
      const cacheTime = new Date(cachedData.summary.lastUpdated).getTime();
      return cacheTime > oneHourAgo;
    },

    async discoverGoogleDriveFiles() {
      const files = [];
      let pageToken = null;
      let processedCount = 0;

      do {
        const response = await this.google_drive.listFilesInPage(pageToken, {
          q: "trashed = false",
          fields: "nextPageToken,files(id,name,mimeType,size,modifiedTime,parents,webViewLink)",
          pageSize: 100,
        });

        if (response.files) {
          for (const file of response.files) {
            if (processedCount >= this.maxFilesPerService) break;
            
            if (this.shouldIncludeFile(file)) {
              files.push({
                id: file.id,
                name: file.name,
                path: file.name,
                type: this.categorizeFileType(file.mimeType),
                mimeType: file.mimeType,
                size: parseInt(file.size) || 0,
                modifiedTime: file.modifiedTime,
                source: "google_drive",
                url: file.webViewLink,
                parents: file.parents || [],
              });
              processedCount++;
            }
          }
        }

        pageToken = response.nextPageToken;
      } while (pageToken && processedCount < this.maxFilesPerService);

      return files;
    },

    async discoverGitHubFiles() {
      const files = [];
      let processedCount = 0;

      try {
        // Get user repositories
        const repos = await this.github.getRepos();
        
        for (const repo of repos) {
          if (processedCount >= this.maxFilesPerService) break;

          try {
            // Get repository contents recursively
            const contents = await this.getRepositoryContents(repo.full_name, "");
            
            for (const item of contents) {
              if (processedCount >= this.maxFilesPerService) break;
              
              if (item.type === "file" && this.shouldIncludeFile(item)) {
                files.push({
                  id: item.sha,
                  name: item.name,
                  path: item.path,
                  type: this.categorizeFileType(item.name),
                  size: item.size || 0,
                  source: "github",
                  repository: repo.full_name,
                  url: item.html_url,
                  downloadUrl: item.download_url,
                });
                processedCount++;
              }
            }
          } catch (repoError) {
            console.warn(`Failed to scan repository ${repo.full_name}:`, repoError.message);
          }
        }
      } catch (error) {
        console.error("Error discovering GitHub files:", error);
        throw error;
      }

      return files;
    },

    async getRepositoryContents(repoFullname, path) {
      const allContents = [];
      
      try {
        const response = await this.github.getRepoContent({
          repoFullname,
          path,
        });

        if (Array.isArray(response)) {
          for (const item of response) {
            allContents.push(item);
            
            // Recursively get subdirectory contents (limited depth)
            if (item.type === "dir" && path.split('/').length < 3) {
              try {
                const subContents = await this.getRepositoryContents(repoFullname, item.path);
                allContents.push(...subContents);
              } catch (subError) {
                console.warn(`Failed to scan subdirectory ${item.path}:`, subError.message);
              }
            }
          }
        } else if (response.type === "file") {
          allContents.push(response);
        }
      } catch (error) {
        if (error.message?.includes('too_large')) {
          console.warn(`Repository ${repoFullname} is too large to scan completely`);
        } else {
          throw error;
        }
      }

      return allContents;
    },

    async discoverDropboxFiles() {
      const files = [];
      
      try {
        const filesList = await this.dropbox.listFilesFolders(
          { path: "", recursive: true },
          this.maxFilesPerService
        );

        for (const item of filesList) {
          if (item[".tag"] === "file" && this.shouldIncludeFile(item)) {
            files.push({
              id: item.id,
              name: item.name,
              path: item.path_display,
              type: this.categorizeFileType(item.name),
              size: item.size || 0,
              modifiedTime: item.server_modified,
              source: "dropbox",
              contentHash: item.content_hash,
            });
          }
        }
      } catch (error) {
        console.error("Error discovering Dropbox files:", error);
        throw error;
      }

      return files;
    },

    shouldIncludeFile(file) {
      // Filter by file size if needed
      const fileSize = file.size || 0;
      if (!this.includeLargeFiles && fileSize > 10 * 1024 * 1024) {
        return false;
      }

      // Filter by file types if specified
      if (this.fileTypes && this.fileTypes.length > 0) {
        const fileType = this.categorizeFileType(file.mimeType || file.name);
        return this.fileTypes.includes(fileType);
      }

      return true;
    },

    categorizeFileType(mimeTypeOrName) {
      const name = mimeTypeOrName || "";
      const lowerName = name.toLowerCase();

      if (lowerName.includes("image") || /\.(jpg|jpeg|png|gif|bmp|svg|webp)$/i.test(name)) {
        return "images";
      }
      if (lowerName.includes("video") || /\.(mp4|avi|mov|mkv|wmv|flv|webm)$/i.test(name)) {
        return "videos";
      }
      if (lowerName.includes("audio") || /\.(mp3|wav|flac|aac|ogg|m4a)$/i.test(name)) {
        return "audio";
      }
      if (lowerName.includes("pdf") || name.endsWith(".pdf")) {
        return "pdfs";
      }
      if (lowerName.includes("document") || /\.(doc|docx|odt|rtf)$/i.test(name)) {
        return "documents";
      }
      if (lowerName.includes("spreadsheet") || /\.(xls|xlsx|ods|csv)$/i.test(name)) {
        return "spreadsheets";
      }
      if (lowerName.includes("presentation") || /\.(ppt|pptx|odp)$/i.test(name)) {
        return "presentations";
      }
      if (/\.(zip|rar|7z|tar|gz|bz2)$/i.test(name)) {
        return "archives";
      }
      if (/\.(js|py|java|cpp|c|html|css|php|rb|go|rs|ts)$/i.test(name)) {
        return "code";
      }
      if (/\.(txt|md|readme|log)$/i.test(name)) {
        return "text";
      }
      
      return "other";
    },

    filterFilesBySize(files) {
      return files.filter(file => {
        if (!this.includeLargeFiles && file.size > 10 * 1024 * 1024) {
          return false;
        }
        return true;
      });
    },

    async categorizeFiles(files) {
      const categories = {
        byType: {},
        bySize: {
          small: [], // < 1MB
          medium: [], // 1MB - 10MB
          large: [], // > 10MB
        },
        byAge: {
          recent: [], // < 30 days
          moderate: [], // 30-365 days
          old: [], // > 365 days
        },
        bySource: {
          google_drive: [],
          github: [],
          dropbox: [],
        },
      };

      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const oneYearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);

      for (const file of files) {
        // Categorize by type
        if (!categories.byType[file.type]) {
          categories.byType[file.type] = [];
        }
        categories.byType[file.type].push(file);

        // Categorize by size
        if (file.size < 1024 * 1024) {
          categories.bySize.small.push(file);
        } else if (file.size < 10 * 1024 * 1024) {
          categories.bySize.medium.push(file);
        } else {
          categories.bySize.large.push(file);
        }

        // Categorize by age
        const modTime = new Date(file.modifiedTime);
        if (modTime > thirtyDaysAgo) {
          categories.byAge.recent.push(file);
        } else if (modTime > oneYearAgo) {
          categories.byAge.moderate.push(file);
        } else {
          categories.byAge.old.push(file);
        }

        // Categorize by source
        categories.bySource[file.source].push(file);
      }

      return categories;
    },

    async generateAiInsights(files) {
      const insights = [];

      try {
        // Prepare summary data for AI analysis
        const summary = {
          totalFiles: files.length,
          fileTypes: {},
          sizeBrackets: { small: 0, medium: 0, large: 0 },
          sources: { google_drive: 0, github: 0, dropbox: 0 },
          recentFiles: 0,
        };

        const now = new Date();
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

        files.forEach(file => {
          // Count file types
          summary.fileTypes[file.type] = (summary.fileTypes[file.type] || 0) + 1;
          
          // Count size brackets
          if (file.size < 1024 * 1024) summary.sizeBrackets.small++;
          else if (file.size < 10 * 1024 * 1024) summary.sizeBrackets.medium++;
          else summary.sizeBrackets.large++;
          
          // Count sources
          summary.sources[file.source]++;
          
          // Count recent files
          if (new Date(file.modifiedTime) > thirtyDaysAgo) {
            summary.recentFiles++;
          }
        });

        const prompt = `Analyze this file inventory and provide organizational insights:

File Summary:
- Total files: ${summary.totalFiles}
- File types: ${JSON.stringify(summary.fileTypes)}
- Size distribution: ${JSON.stringify(summary.sizeBrackets)}
- Sources: ${JSON.stringify(summary.sources)}
- Recent files (last 30 days): ${summary.recentFiles}

Please provide:
1. Key patterns and trends
2. Organization recommendations
3. Potential duplicate or cleanup opportunities
4. Storage optimization suggestions

Keep response concise and actionable.`;

        const response = await $.services.openai.completions.create({
          model: "gpt-4o",
          messages: [
            { role: "system", content: "You are a file organization expert. Provide concise, actionable insights about file management and organization." },
            { role: "user", content: prompt }
          ],
          temperature: 0.7,
          max_tokens: 1000,
        });

        const aiAnalysis = response.choices[0].message.content;
        
        insights.push({
          type: "ai_analysis",
          content: aiAnalysis,
          generatedAt: new Date().toISOString(),
        });

        // Add specific insights based on the data
        if (summary.sources.github > 0) {
          insights.push({
            type: "code_files",
            content: `Found ${summary.sources.github} files in GitHub repositories. Consider organizing by project or language.`,
          });
        }

        if (summary.sizeBrackets.large > 0) {
          insights.push({
            type: "large_files",
            content: `${summary.sizeBrackets.large} large files detected. These may benefit from compression or archival.`,
          });
        }

        if (summary.recentFiles / summary.totalFiles < 0.1) {
          insights.push({
            type: "stale_files",
            content: "Many files haven't been modified recently. Consider archiving or organizing older files.",
          });
        }

      } catch (error) {
        console.error("AI analysis failed:", error);
        insights.push({
          type: "error",
          content: "AI analysis unavailable, but file categorization completed successfully.",
        });
      }

      return insights;
    },

    formatBytes(bytes) {
      if (bytes === 0) return '0 Bytes';
      const k = 1024;
      const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    },
  },
});