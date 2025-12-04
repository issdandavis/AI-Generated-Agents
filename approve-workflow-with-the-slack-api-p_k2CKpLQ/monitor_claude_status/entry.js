import { axios } from "@pipedream/platform"

export default defineComponent({
  name: "Check Claude.ai Service Status",
  description: "Check if Claude.ai service is accessible and responding without requiring authentication",
  type: "action",
  async run({ $ }) {
    try {
      const startTime = Date.now()
      
      // Check Claude.ai main website accessibility
      const response = await axios($, {
        url: "https://claude.ai",
        method: "GET",
        timeout: 10000,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
        }
      })
      
      const endTime = Date.now()
      const responseTime = endTime - startTime
      
      const status = {
        service: "Claude.ai",
        status: "operational",
        statusCode: response.status || 200,
        responseTime: `${responseTime}ms`,
        timestamp: new Date().toISOString(),
        accessible: true,
        message: "Claude.ai is accessible and responding normally"
      }
      
      $.export("$summary", `Claude.ai is operational (${responseTime}ms response time)`)
      
      return status
      
    } catch (error) {
      const status = {
        service: "Claude.ai",
        status: "error",
        statusCode: error.response?.status || null,
        responseTime: null,
        timestamp: new Date().toISOString(),
        accessible: false,
        message: error.message || "Unable to reach Claude.ai",
        error: {
          code: error.code,
          message: error.message,
          statusText: error.response?.statusText
        }
      }
      
      $.export("$summary", `Claude.ai appears to be having issues: ${error.message}`)
      
      return status
    }
  }
})