import { axios } from "@pipedream/platform"

export default defineComponent({
  name: "Check Zapier Service Status",
  description: "Check the current status of Zapier services without authentication",
  type: "action",
  async run({ $ }) {
    try {
      // Check Zapier's status page API
      const statusResponse = await axios($, {
        url: "https://status.zapier.com/api/v2/status.json",
        method: "GET",
        headers: {
          "Accept": "application/json",
          "User-Agent": "Pipedream-Status-Check"
        }
      });

      // Get detailed component status
      const componentsResponse = await axios($, {
        url: "https://status.zapier.com/api/v2/components.json",
        method: "GET",
        headers: {
          "Accept": "application/json",
          "User-Agent": "Pipedream-Status-Check"
        }
      });

      // Get recent incidents
      const incidentsResponse = await axios($, {
        url: "https://status.zapier.com/api/v2/incidents.json",
        method: "GET",
        headers: {
          "Accept": "application/json",
          "User-Agent": "Pipedream-Status-Check"
        }
      });

      const overallStatus = statusResponse.status;
      const components = componentsResponse.components || [];
      const incidents = incidentsResponse.incidents || [];

      // Filter for active incidents
      const activeIncidents = incidents.filter(incident => 
        incident.status !== "resolved" && incident.status !== "postmortem"
      );

      // Count components by status
      const componentsByStatus = components.reduce((acc, component) => {
        const status = component.status;
        acc[status] = (acc[status] || 0) + 1;
        return acc;
      }, {});

      const result = {
        overall_status: overallStatus.indicator,
        status_description: overallStatus.description,
        last_updated: new Date().toISOString(),
        components_summary: componentsByStatus,
        total_components: components.length,
        active_incidents_count: activeIncidents.length,
        components: components.map(component => ({
          name: component.name,
          status: component.status,
          description: component.description
        })),
        active_incidents: activeIncidents.map(incident => ({
          name: incident.name,
          status: incident.status,
          impact: incident.impact,
          created_at: incident.created_at,
          shortlink: incident.shortlink
        }))
      };

      const statusEmoji = overallStatus.indicator === "none" ? "✅" : 
                         overallStatus.indicator === "minor" ? "⚠️" : 
                         overallStatus.indicator === "major" ? "🚨" : "❓";

      $.export("$summary", 
        `${statusEmoji} Zapier Status: ${overallStatus.description} | ` +
        `${components.length} components monitored | ` +
        `${activeIncidents.length} active incidents`
      );

      return result;

    } catch (error) {
      // Fallback: try to get basic status from main status page
      try {
        const fallbackResponse = await axios($, {
          url: "https://status.zapier.com",
          method: "GET",
          headers: {
            "User-Agent": "Pipedream-Status-Check"
          }
        });

        // Basic HTML parsing to extract status (since cheerio is blacklisted)
        const htmlContent = fallbackResponse;
        const isOperational = htmlContent.includes("All Systems Operational") || 
                             htmlContent.includes("operational") ||
                             !htmlContent.includes("incident");

        const fallbackResult = {
          overall_status: isOperational ? "operational" : "issues_detected",
          status_description: isOperational ? "All systems appear operational" : "Potential issues detected",
          last_updated: new Date().toISOString(),
          method_used: "fallback_html_check",
          note: "Using fallback method due to API unavailability"
        };

        $.export("$summary", 
          `${isOperational ? "✅" : "⚠️"} Zapier Status (Fallback): ${fallbackResult.status_description}`
        );

        return fallbackResult;

      } catch (fallbackError) {
        const errorResult = {
          status: "unknown",
          error: "Unable to check Zapier status",
          details: error.message,
          fallback_error: fallbackError.message,
          last_updated: new Date().toISOString()
        };

        $.export("$summary", "❓ Unable to determine Zapier status - service may be unreachable");

        return errorResult;
      }
    }
  }
})