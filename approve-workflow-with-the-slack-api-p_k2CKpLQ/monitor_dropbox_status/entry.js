import dropbox from "@pipedream/dropbox"

export default defineComponent({
  name: "Monitor All Dropbox Folders",
  description: "Comprehensively monitors all Dropbox folders and provides complete account status including recent changes, storage usage, and folder structure",
  type: "action",
  props: {
    dropbox,
    includeDeleted: {
      type: "boolean",
      label: "Include Deleted Files",
      description: "Include deleted files in the monitoring results",
      default: false,
    },
    limit: {
      propDefinition: [
        dropbox,
        "limit",
      ],
      default: 100,
    },
  },
  methods: {
    async getAccountInfo() {
      const dpx = await this.dropbox.sdk();
      const accountResponse = await dpx.usersGetCurrentAccount();
      const spaceUsageResponse = await dpx.usersGetSpaceUsage();
      
      return {
        account: accountResponse.result,
        spaceUsage: spaceUsageResponse.result,
      };
    },
    async getAllChanges() {
      const dpx = await this.dropbox.sdk();
      
      // Get latest cursor for root folder (recursive)
      const latestCursorResponse = await dpx.filesListFolderGetLatestCursor({
        path: "",
        recursive: true,
        include_deleted: this.includeDeleted,
      });
      
      const cursor = latestCursorResponse.result.cursor;
      
      // Get all changes since a reasonable time ago by getting recent changes
      const changesResponse = await dpx.filesListFolderContinue({
        cursor,
      });
      
      return changesResponse.result.entries || [];
    },
    async getRootFolderStructure() {
      try {
        const folders = await this.dropbox.listFilesFolders({
          path: "",
          recursive: false,
          include_deleted: this.includeDeleted,
        }, this.limit);
        
        return folders || [];
      } catch (error) {
        console.log("Error getting root folder structure:", error);
        return [];
      }
    },
    async getSharedLinks() {
      try {
        const { result } = await this.dropbox.listSharedLinks({});
        return result.links || [];
      } catch (error) {
        console.log("Error getting shared links:", error);
        return [];
      }
    },
    formatBytes(bytes) {
      if (bytes === 0) return '0 Bytes';
      const k = 1024;
      const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    },
  },
  async run({ $ }) {
    try {
      // Get comprehensive account information
      const { account, spaceUsage } = await this.getAccountInfo();
      
      // Get root folder structure
      const rootStructure = await this.getRootFolderStructure();
      
      // Get recent changes across all folders
      const recentChanges = await this.getAllChanges();
      
      // Get shared links
      const sharedLinks = await this.getSharedLinks();
      
      // Process the data for better insights
      const folderCount = rootStructure.filter(item => item[".tag"] === "folder").length;
      const fileCount = rootStructure.filter(item => item[".tag"] === "file").length;
      
      const changesByType = recentChanges.reduce((acc, change) => {
        const tag = change[".tag"];
        acc[tag] = (acc[tag] || 0) + 1;
        return acc;
      }, {});
      
      const usedSpace = spaceUsage.used;
      const allocatedSpace = spaceUsage.allocation?.allocated || spaceUsage.allocation?.individual?.allocated;
      const spaceUtilization = allocatedSpace ? (usedSpace / allocatedSpace * 100).toFixed(2) : "Unknown";
      
      const result = {
        account: {
          name: account.name.display_name,
          email: account.email,
          country: account.country,
          accountType: account.account_type[".tag"],
          accountId: account.account_id,
        },
        storage: {
          used: this.formatBytes(usedSpace),
          allocated: this.formatBytes(allocatedSpace || 0),
          usedBytes: usedSpace,
          allocatedBytes: allocatedSpace,
          utilizationPercentage: spaceUtilization + "%",
        },
        structure: {
          rootFolderCount: folderCount,
          rootFileCount: fileCount,
          totalRootItems: rootStructure.length,
        },
        recentActivity: {
          totalChanges: recentChanges.length,
          changesByType: changesByType,
          recentChanges: recentChanges.slice(0, 10).map(change => ({
            name: change.name,
            type: change[".tag"],
            path: change.path_display,
            modified: change.server_modified || change.client_modified,
          })),
        },
        sharing: {
          totalSharedLinks: sharedLinks.length,
          sharedLinks: sharedLinks.slice(0, 5).map(link => ({
            name: link.name,
            url: link.url,
            linkPermissions: link.link_permissions,
            expires: link.expires,
          })),
        },
        monitoring: {
          timestamp: new Date().toISOString(),
          includeDeleted: this.includeDeleted,
          resultsLimited: this.limit,
        },
      };
      
      $.export("$summary", `Successfully monitored Dropbox account for ${account.name.display_name}. Found ${rootStructure.length} root items, ${recentChanges.length} recent changes, and ${sharedLinks.length} shared links. Storage: ${this.formatBytes(usedSpace)} used (${spaceUtilization}% of allocated space).`);
      
      return result;
      
    } catch (error) {
      console.error("Error monitoring Dropbox:", error);
      throw new Error(`Failed to monitor Dropbox account: ${error.message}`);
    }
  },
});