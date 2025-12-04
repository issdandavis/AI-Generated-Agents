import dropbox from "@pipedream/dropbox"
import github from "@pipedream/github"
import { axios } from "@pipedream/platform"

export default defineComponent({
  name: "Sync GitHub Repository to Dropbox",
  description: "Automated file synchronization system that backs up GitHub repository files to Dropbox with organized folder structure and metadata",
  type: "action",
  props: {
    dropbox,
    github,
    repoFullname: {
      propDefinition: [
        github,
        "repoFullname",
      ],
      description: "The GitHub repository to sync (format: owner/repo)",
    },
    dropboxBasePath: {
      type: "string",
      label: "Dropbox Base Path",
      description: "Base folder path in Dropbox where repository will be synced",
      default: "/GitHub-Sync",
    },
    includeMetadata: {
      type: "boolean",
      label: "Include Metadata",
      description: "Create metadata files with commit information and file details",
      default: true,
    },
    syncBranch: {
      type: "string",
      label: "Branch to Sync",
      description: "Specific branch to sync (defaults to repository default branch)",
      optional: true,
    },
    maxFileSize: {
      type: "integer",
      label: "Max File Size (MB)",
      description: "Maximum file size to sync in MB (files larger than this will be skipped)",
      default: 50,
      min: 1,
      max: 150,
    },
    excludeExtensions: {
      type: "string[]",
      label: "Exclude File Extensions",
      description: "File extensions to exclude from sync (without dots, e.g., 'exe', 'zip')",
      optional: true,
    },
  },
  async run({ $ }) {
    const [owner, repo] = this.repoFullname.split("/");
    const maxFileSizeBytes = this.maxFileSize * 1024 * 1024;
    
    // Get repository information
    const repoInfo = await this.github.getRepo({
      repoFullname: this.repoFullname,
    });
    
    const syncBranch = this.syncBranch || repoInfo.default_branch;
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const syncFolderPath = `${this.dropboxBasePath}/${owner}-${repo}/${timestamp}`;
    
    // Create base sync folder in Dropbox
    try {
      await this.dropbox.createFolder({
        path: syncFolderPath,
        autorename: false,
      });
    } catch (error) {
      if (!error.error?.error?.path?.[".tag"] === "conflict") {
        throw error;
      }
    }
    
    // Get repository tree to get all files
    const treeResponse = await axios($, {
      url: `https://api.github.com/repos/${this.repoFullname}/git/trees/${syncBranch}`,
      headers: {
        Authorization: `Bearer ${this.github.$auth.oauth_access_token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      params: {
        recursive: 1,
      },
    });
    
    const files = treeResponse.tree.filter(item => item.type === "blob");
    let syncedFiles = 0;
    let skippedFiles = 0;
    const syncResults = [];
    
    // Create metadata object
    const syncMetadata = {
      repository: {
        name: repoInfo.name,
        full_name: repoInfo.full_name,
        description: repoInfo.description,
        html_url: repoInfo.html_url,
        default_branch: repoInfo.default_branch,
        language: repoInfo.language,
        size: repoInfo.size,
        created_at: repoInfo.created_at,
        updated_at: repoInfo.updated_at,
        pushed_at: repoInfo.pushed_at,
      },
      sync: {
        timestamp: new Date().toISOString(),
        branch: syncBranch,
        total_files: files.length,
        dropbox_path: syncFolderPath,
        max_file_size_mb: this.maxFileSize,
        excluded_extensions: this.excludeExtensions || [],
      },
      files: [],
    };
    
    // Process files in batches to avoid rate limits
    const batchSize = 10;
    for (let i = 0; i < files.length; i += batchSize) {
      const batch = files.slice(i, i + batchSize);
      
      await Promise.all(batch.map(async (file) => {
        try {
          // Check file extension
          const fileExtension = file.path.split('.').pop()?.toLowerCase();
          if (this.excludeExtensions && this.excludeExtensions.includes(fileExtension)) {
            skippedFiles++;
            syncResults.push({
              path: file.path,
              status: "skipped",
              reason: "excluded_extension",
            });
            return;
          }
          
          // Check file size
          if (file.size > maxFileSizeBytes) {
            skippedFiles++;
            syncResults.push({
              path: file.path,
              status: "skipped",
              reason: "file_too_large",
              size: file.size,
            });
            return;
          }
          
          // Get file content
          const fileContent = await this.github.getRepoContent({
            repoFullname: this.repoFullname,
            path: file.path,
            mediaType: "application/vnd.github.raw",
          });
          
          // Create folder structure in Dropbox if needed
          const filePath = file.path;
          const pathParts = filePath.split('/');
          const fileName = pathParts.pop();
          
          if (pathParts.length > 0) {
            const folderPath = `${syncFolderPath}/${pathParts.join('/')}`;
            try {
              await this.dropbox.createFolder({
                path: folderPath,
                autorename: false,
              });
            } catch (error) {
              // Folder might already exist, continue
              if (!error.error?.error?.path?.[".tag"] === "conflict") {
                console.log(`Warning: Could not create folder ${folderPath}:`, error.message);
              }
            }
          }
          
          // Upload file to Dropbox
          const dropboxPath = `${syncFolderPath}/${filePath}`;
          
          let fileBuffer;
          if (typeof fileContent === 'string') {
            fileBuffer = Buffer.from(fileContent, 'utf8');
          } else {
            fileBuffer = Buffer.from(fileContent);
          }
          
          await this.dropbox.uploadFile({
            path: dropboxPath,
            contents: fileBuffer,
            mode: 'overwrite',
            autorename: false,
          });
          
          syncedFiles++;
          syncResults.push({
            path: file.path,
            status: "synced",
            dropbox_path: dropboxPath,
            size: file.size,
            sha: file.sha,
          });
          
          // Add to metadata
          syncMetadata.files.push({
            path: file.path,
            sha: file.sha,
            size: file.size,
            type: file.type,
            mode: file.mode,
            dropbox_path: dropboxPath,
          });
          
        } catch (error) {
          skippedFiles++;
          syncResults.push({
            path: file.path,
            status: "error",
            error: error.message,
          });
          console.log(`Error syncing file ${file.path}:`, error.message);
        }
      }));
      
      // Small delay between batches to respect rate limits
      if (i + batchSize < files.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
    
    // Update final metadata
    syncMetadata.sync.synced_files = syncedFiles;
    syncMetadata.sync.skipped_files = skippedFiles;
    syncMetadata.sync.completed_at = new Date().toISOString();
    
    // Create metadata file in Dropbox if requested
    if (this.includeMetadata) {
      const metadataPath = `${syncFolderPath}/_sync_metadata.json`;
      await this.dropbox.uploadFile({
        path: metadataPath,
        contents: Buffer.from(JSON.stringify(syncMetadata, null, 2), 'utf8'),
        mode: 'overwrite',
        autorename: false,
      });
    }
    
    // Create summary file
    const summaryContent = `GitHub Repository Sync Summary
=================================

Repository: ${repoInfo.full_name}
Branch: ${syncBranch}
Sync Date: ${new Date().toISOString()}
Dropbox Location: ${syncFolderPath}

Files Processed: ${files.length}
Files Synced: ${syncedFiles}
Files Skipped: ${skippedFiles}

${skippedFiles > 0 ? `
Skipped Files Breakdown:
${syncResults.filter(r => r.status === "skipped" || r.status === "error")
  .map(r => `- ${r.path}: ${r.reason || r.error}`)
  .join('\n')}
` : ''}

Sync completed successfully!
`;
    
    await this.dropbox.uploadFile({
      path: `${syncFolderPath}/_sync_summary.txt`,
      contents: Buffer.from(summaryContent, 'utf8'),
      mode: 'overwrite',
      autorename: false,
    });
    
    $.export("$summary", `Successfully synced ${syncedFiles} files from ${this.repoFullname} to Dropbox. ${skippedFiles} files were skipped.`);
    
    return {
      repository: {
        name: repoInfo.name,
        full_name: repoInfo.full_name,
        branch: syncBranch,
        url: repoInfo.html_url,
      },
      sync: {
        timestamp: syncMetadata.sync.timestamp,
        dropbox_path: syncFolderPath,
        total_files: files.length,
        synced_files: syncedFiles,
        skipped_files: skippedFiles,
        completed_at: syncMetadata.sync.completed_at,
      },
      summary: syncResults,
      metadata_included: this.includeMetadata,
    };
  },
})