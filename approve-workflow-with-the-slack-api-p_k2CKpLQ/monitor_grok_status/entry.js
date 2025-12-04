import { axios } from "@pipedream/platform"

export default defineComponent({
  name: "Check Grok/X Service Status",
  description: "Check the status of Grok/X services without requiring authentication by monitoring public endpoints and status indicators",
  type: "action",
  async run({ $ }) {
    const statusResults = {
      timestamp: new Date().toISOString(),
      overall_status: "unknown",
      checks: []
    }

    // Check 1: X API public status endpoint
    try {
      const apiStatusResponse = await axios($, {
        url: "https://api.twitterstat.us/api/v1/status",
        method: "GET",
        timeout: 10000,
        validateStatus: () => true // Accept any status code
      })
      
      statusResults.checks.push({
        name: "X API Status Service",
        status: apiStatusResponse ? "online" : "offline",
        response_time: Date.now(),
        details: apiStatusResponse || "No response"
      })
    } catch (error) {
      statusResults.checks.push({
        name: "X API Status Service",
        status: "error",
        error: error.message
      })
    }

    // Check 2: X's public help endpoint (no auth required)
    try {
      const helpResponse = await axios($, {
        url: "https://help.twitter.com/en/rules-and-policies/twitter-api",
        method: "GET",
        timeout: 10000,
        validateStatus: (status) => status < 500 // Consider 4xx as working
      })
      
      statusResults.checks.push({
        name: "X Help Pages",
        status: "online",
        response_code: helpResponse.status || "unknown"
      })
    } catch (error) {
      statusResults.checks.push({
        name: "X Help Pages", 
        status: "offline",
        error: error.message
      })
    }

    // Check 3: X Developer portal (public access)
    try {
      const devResponse = await axios($, {
        url: "https://developer.twitter.com/",
        method: "GET",
        timeout: 10000,
        validateStatus: (status) => status < 500
      })
      
      statusResults.checks.push({
        name: "X Developer Portal",
        status: "online",
        response_code: devResponse.status || "unknown"
      })
    } catch (error) {
      statusResults.checks.push({
        name: "X Developer Portal",
        status: "offline", 
        error: error.message
      })
    }

    // Check 4: Try to access X's public API v2 without auth (will return 401 but confirms service is up)
    try {
      const apiResponse = await axios($, {
        url: "https://api.twitter.com/2/tweets/search/recent",
        method: "GET",
        timeout: 10000,
        validateStatus: () => true // Accept any status code
      })
      
      const isServiceUp = apiResponse.status === 401 || apiResponse.status === 403 || apiResponse.status === 200
      
      statusResults.checks.push({
        name: "X API v2 Endpoint",
        status: isServiceUp ? "online" : "degraded",
        response_code: apiResponse.status,
        note: apiResponse.status === 401 ? "Service responding (auth required as expected)" : 
              apiResponse.status === 403 ? "Service responding (forbidden as expected)" :
              "Unexpected response"
      })
    } catch (error) {
      statusResults.checks.push({
        name: "X API v2 Endpoint",
        status: "offline",
        error: error.message
      })
    }

    // Determine overall status
    const onlineChecks = statusResults.checks.filter(check => check.status === "online").length
    const totalChecks = statusResults.checks.length
    
    if (onlineChecks === totalChecks) {
      statusResults.overall_status = "operational"
    } else if (onlineChecks > totalChecks / 2) {
      statusResults.overall_status = "degraded"
    } else if (onlineChecks > 0) {
      statusResults.overall_status = "partial_outage"
    } else {
      statusResults.overall_status = "major_outage"
    }

    // Add status summary
    statusResults.summary = {
      operational_services: onlineChecks,
      total_services_checked: totalChecks,
      health_percentage: Math.round((onlineChecks / totalChecks) * 100)
    }

    $.export("$summary", `Grok/X service status check completed. Overall status: ${statusResults.overall_status.replace('_', ' ').toUpperCase()}. ${onlineChecks}/${totalChecks} services operational (${statusResults.summary.health_percentage}% healthy).`)
    
    return statusResults
  }
})