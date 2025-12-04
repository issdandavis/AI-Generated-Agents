import openai from "@pipedream/openai"
import google_sheets from "@pipedream/google_sheets"

export default defineComponent({
  name: "Intelligent File Search and Retrieval System",
  description: "Create a comprehensive searchable database that indexes files with AI-generated summaries, smart tags, and metadata for instant retrieval across all connected cloud services",
  type: "action",
  props: {
    openai,
    google_sheets,
    spreadsheetId: {
      propDefinition: [
        google_sheets,
        "sheetID",
      ],
      description: "Select the spreadsheet to use as your file index database",
    },
    operation: {
      type: "string",
      label: "Operation",
      description: "Choose whether to index a new file or search existing files",
      options: [
        { label: "Index New File", value: "index" },
        { label: "Search Files", value: "search" }
      ],
      default: "index",
    },
    fileName: {
      type: "string",
      label: "File Name",
      description: "Name of the file to index",
      optional: true,
    },
    filePath: {
      type: "string",
      label: "File Path/URL",
      description: "Full path or URL to the file",
      optional: true,
    },
    fileContent: {
      type: "string",
      label: "File Content",
      description: "Text content of the file for AI analysis",
      optional: true,
    },
    fileType: {
      type: "string",
      label: "File Type",
      description: "Type/extension of the file (e.g., pdf, docx, txt)",
      optional: true,
    },
    cloudService: {
      type: "string",
      label: "Cloud Service",
      description: "Source cloud service (e.g., Google Drive, Dropbox, OneDrive)",
      optional: true,
    },
    searchQuery: {
      type: "string",
      label: "Search Query",
      description: "Search term to find files (used when operation is 'search')",
      optional: true,
    },
    fileSize: {
      type: "string",
      label: "File Size",
      description: "Size of the file",
      optional: true,
    },
    lastModified: {
      type: "string",
      label: "Last Modified Date",
      description: "When the file was last modified",
      optional: true,
    },
  },
  methods: {
    async initializeIndexSheet(spreadsheetId) {
      try {
        const { sheets } = await this.google_sheets.getSpreadsheet(spreadsheetId);
        const indexSheet = sheets.find(sheet => sheet.properties.title === "File Index");
        
        if (!indexSheet) {
          await this.google_sheets.createWorksheet(spreadsheetId, {
            title: "File Index"
          });
          
          // Add headers to the new sheet
          await this.google_sheets.updateSpreadsheet({
            spreadsheetId,
            range: "File Index!A1:J1",
            valueInputOption: "RAW",
            resource: {
              values: [[
                "File Name",
                "File Path/URL",
                "File Type",
                "Cloud Service",
                "File Size",
                "Last Modified",
                "AI Summary",
                "Smart Tags",
                "Content Preview",
                "Index Date"
              ]]
            }
          });
        }
      } catch (error) {
        throw new Error(`Failed to initialize index sheet: ${error.message}`);
      }
    },

    async generateAISummaryAndTags(fileName, fileContent, fileType) {
      const prompt = `Analyze the following file and provide a comprehensive analysis:

File Name: ${fileName}
File Type: ${fileType}
Content: ${fileContent.substring(0, 4000)}

Please provide:
1. A concise summary (2-3 sentences) of the main content
2. Smart tags (5-10 relevant keywords/topics that would help with searching)
3. Content category (e.g., document, presentation, spreadsheet, image, etc.)

Format your response as JSON with keys: summary, tags (array), category`;

      const response = await $.services.openai.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: "You are an expert file analyst. Analyze files and generate concise summaries and relevant search tags." },
          { role: "user", content: prompt }
        ],
        temperature: 0.3
      });

      return JSON.parse(response.choices[0].message.content);
    },

    async indexFile(fileData) {
      const {
        fileName, filePath, fileContent, fileType, cloudService, fileSize, lastModified
      } = fileData;

      // Generate AI analysis
      const aiAnalysis = await this.generateAISummaryAndTags(fileName, fileContent, fileType);
      
      // Prepare data for indexing
      const indexData = [
        fileName || "Unknown",
        filePath || "",
        fileType || "Unknown",
        cloudService || "Unknown",
        fileSize || "Unknown",
        lastModified || new Date().toISOString(),
        aiAnalysis.summary || "No summary available",
        Array.isArray(aiAnalysis.tags) ? aiAnalysis.tags.join(", ") : "",
        fileContent ? fileContent.substring(0, 200) + "..." : "",
        new Date().toISOString()
      ];

      // Add to spreadsheet
      await this.google_sheets.addRowsToSheet({
        spreadsheetId: this.spreadsheetId,
        range: "File Index",
        rows: [indexData]
      });

      return {
        indexed: true,
        fileName,
        summary: aiAnalysis.summary,
        tags: aiAnalysis.tags,
        indexDate: new Date().toISOString()
      };
    },

    async searchFiles(query) {
      // Get all indexed files
      const { values } = await this.google_sheets.getSpreadsheetValues(
        this.spreadsheetId,
        "File Index!A:J"
      );

      if (!values || values.length <= 1) {
        return [];
      }

      const headers = values[0];
      const fileRows = values.slice(1);
      
      // Filter files based on search query
      const searchResults = fileRows.filter(row => {
        const fileData = {
          fileName: row[0] || "",
          filePath: row[1] || "",
          fileType: row[2] || "",
          cloudService: row[3] || "",
          summary: row[6] || "",
          tags: row[7] || "",
          contentPreview: row[8] || ""
        };

        const searchFields = Object.values(fileData).join(" ").toLowerCase();
        return searchFields.includes(query.toLowerCase());
      });

      // Format results
      return searchResults.map(row => ({
        fileName: row[0],
        filePath: row[1],
        fileType: row[2],
        cloudService: row[3],
        fileSize: row[4],
        lastModified: row[5],
        summary: row[6],
        tags: row[7],
        contentPreview: row[8],
        indexDate: row[9]
      }));
    }
  },
  async run({ $ }) {
    // Initialize the index sheet if needed
    await this.initializeIndexSheet(this.spreadsheetId);

    if (this.operation === "index") {
      // Index a new file
      if (!this.fileName && !this.fileContent) {
        throw new Error("File name or file content is required for indexing");
      }

      const fileData = {
        fileName: this.fileName,
        filePath: this.filePath,
        fileContent: this.fileContent,
        fileType: this.fileType,
        cloudService: this.cloudService,
        fileSize: this.fileSize,
        lastModified: this.lastModified
      };

      const result = await this.indexFile(fileData);
      
      $.export("$summary", `Successfully indexed file "${result.fileName}" with AI-generated summary and ${result.tags?.length || 0} smart tags`);
      
      return {
        operation: "index",
        success: true,
        fileIndexed: result.fileName,
        aiSummary: result.summary,
        smartTags: result.tags,
        indexDate: result.indexDate,
        spreadsheetId: this.spreadsheetId
      };

    } else if (this.operation === "search") {
      // Search indexed files
      if (!this.searchQuery) {
        throw new Error("Search query is required for search operation");
      }

      const searchResults = await this.searchFiles(this.searchQuery);
      
      $.export("$summary", `Found ${searchResults.length} files matching "${this.searchQuery}"`);
      
      return {
        operation: "search",
        query: this.searchQuery,
        resultsCount: searchResults.length,
        results: searchResults,
        spreadsheetId: this.spreadsheetId
      };
    }

    throw new Error("Invalid operation. Choose 'index' or 'search'");
  }
})