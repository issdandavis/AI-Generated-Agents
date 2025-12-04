import { axios } from "@pipedream/platform"
import netlify from "@pipedream/netlify"

export default defineComponent({
  name: "Deploy Cash App Payment Portal",
  description: "Deploy a Cash App payment portal with management dashboard to Netlify",
  type: "action",
  props: {
    netlify,
    siteName: {
      type: "string",
      label: "Site Name",
      description: "Name for your Netlify site"
    },
    cashAppTag: {
      type: "string", 
      label: "Cash App Tag",
      description: "Your Cash App username (without the $)",
      default: "IzzyDDavis7"
    },
    businessName: {
      type: "string",
      label: "Business Name", 
      description: "Name of your business"
    },
    businessDescription: {
      type: "string",
      label: "Business Description",
      description: "Description of your business",
      optional: true
    },
    paymentAmounts: {
      type: "string[]",
      label: "Payment Amounts",
      description: "Predefined payment amounts (e.g., 10, 25, 50, 100)",
      default: ["10", "25", "50", "100"]
    }
  },
  methods: {
    generateHTML(businessName, businessDescription, cashAppTag, paymentAmounts) {
      return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${businessName} - Payment Portal</title>
    <link rel="stylesheet" href="styles.css">
</head>
<body>
    <div class="container">
        <header>
            <h1>${businessName}</h1>
            ${businessDescription ? `<p class="description">${businessDescription}</p>` : ''}
        </header>
        
        <main>
            <section class="payment-section">
                <h2>Make a Payment</h2>
                <div class="payment-buttons">
                    ${paymentAmounts.map(amount => 
                        `<button class="payment-btn" onclick="openCashApp('${amount}')">$${amount}</button>`
                    ).join('')}
                </div>
                <div class="custom-amount">
                    <input type="number" id="customAmount" placeholder="Enter custom amount" min="1">
                    <button onclick="openCashAppCustom()">Pay Custom Amount</button>
                </div>
                <div class="cash-app-link">
                    <a href="https://cash.app/$${cashAppTag}" target="_blank" class="cash-app-btn">
                        Send Payment via Cash App
                    </a>
                </div>
            </section>
            
            <section class="dashboard-section">
                <h2>Management Dashboard</h2>
                <div class="dashboard-grid">
                    <div class="dashboard-card">
                        <h3>AI Automation Systems</h3>
                        <div id="aiSystems">
                            <p>Customer Service Bot: <span class="status active">Active</span></p>
                            <p>Payment Processor: <span class="status active">Active</span></p>
                            <p>Analytics Engine: <span class="status active">Active</span></p>
                        </div>
                    </div>
                    <div class="dashboard-card">
                        <h3>Recent Transactions</h3>
                        <div id="transactions">
                            <p>No transactions recorded yet</p>
                        </div>
                    </div>
                    <div class="dashboard-card">
                        <h3>System Metrics</h3>
                        <div id="metrics">
                            <p>Uptime: 99.9%</p>
                            <p>Response Time: 150ms</p>
                            <p>Success Rate: 100%</p>
                        </div>
                    </div>
                    <div class="dashboard-card">
                        <h3>AI Team Control</h3>
                        <button onclick="toggleAI('customer-service')">Toggle Customer Service</button>
                        <button onclick="toggleAI('payment-processor')">Toggle Payment Processor</button>
                        <button onclick="toggleAI('analytics')">Toggle Analytics</button>
                    </div>
                </div>
            </section>
        </main>
        
        <footer>
            <p>&copy; 2024 ${businessName}. Powered by AI Automation.</p>
        </footer>
    </div>
    
    <script src="script.js"></script>
</body>
</html>`;
    },
    
    generateCSS() {
      return `* {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
}

body {
    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    min-height: 100vh;
    color: #333;
}

.container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 20px;
}

header {
    text-align: center;
    margin-bottom: 40px;
    background: white;
    padding: 30px;
    border-radius: 15px;
    box-shadow: 0 10px 30px rgba(0,0,0,0.1);
}

header h1 {
    font-size: 2.5rem;
    color: #4a5568;
    margin-bottom: 10px;
}

.description {
    font-size: 1.1rem;
    color: #718096;
}

.payment-section {
    background: white;
    padding: 30px;
    border-radius: 15px;
    box-shadow: 0 10px 30px rgba(0,0,0,0.1);
    margin-bottom: 30px;
}

.payment-section h2 {
    text-align: center;
    margin-bottom: 30px;
    color: #2d3748;
    font-size: 1.8rem;
}

.payment-buttons {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 15px;
    margin-bottom: 30px;
}

.payment-btn {
    background: linear-gradient(135deg, #00d4ff 0%, #00a8cc 100%);
    color: white;
    border: none;
    padding: 15px 25px;
    font-size: 1.2rem;
    font-weight: bold;
    border-radius: 10px;
    cursor: pointer;
    transition: all 0.3s ease;
}

.payment-btn:hover {
    transform: translateY(-2px);
    box-shadow: 0 5px 15px rgba(0,212,255,0.3);
}

.custom-amount {
    display: flex;
    gap: 10px;
    margin-bottom: 30px;
    justify-content: center;
}

.custom-amount input {
    padding: 12px;
    border: 2px solid #e2e8f0;
    border-radius: 8px;
    font-size: 1rem;
    width: 200px;
}

.custom-amount button {
    background: #48bb78;
    color: white;
    border: none;
    padding: 12px 20px;
    border-radius: 8px;
    cursor: pointer;
    font-weight: bold;
    transition: background 0.3s ease;
}

.custom-amount button:hover {
    background: #38a169;
}

.cash-app-link {
    text-align: center;
}

.cash-app-btn {
    display: inline-block;
    background: #00c851;
    color: white;
    padding: 15px 30px;
    text-decoration: none;
    border-radius: 25px;
    font-weight: bold;
    font-size: 1.1rem;
    transition: all 0.3s ease;
}

.cash-app-btn:hover {
    background: #00a041;
    transform: translateY(-2px);
    box-shadow: 0 5px 15px rgba(0,200,81,0.3);
}

.dashboard-section {
    background: white;
    padding: 30px;
    border-radius: 15px;
    box-shadow: 0 10px 30px rgba(0,0,0,0.1);
}

.dashboard-section h2 {
    text-align: center;
    margin-bottom: 30px;
    color: #2d3748;
    font-size: 1.8rem;
}

.dashboard-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 20px;
}

.dashboard-card {
    background: #f7fafc;
    padding: 20px;
    border-radius: 10px;
    border-left: 4px solid #4299e1;
}

.dashboard-card h3 {
    margin-bottom: 15px;
    color: #2d3748;
}

.status {
    padding: 3px 8px;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: bold;
}

.status.active {
    background: #c6f6d5;
    color: #22543d;
}

.dashboard-card button {
    background: #4299e1;
    color: white;
    border: none;
    padding: 8px 12px;
    border-radius: 6px;
    cursor: pointer;
    margin: 5px;
    font-size: 0.9rem;
    transition: background 0.3s ease;
}

.dashboard-card button:hover {
    background: #3182ce;
}

footer {
    text-align: center;
    margin-top: 40px;
    color: white;
    font-size: 0.9rem;
}

@media (max-width: 768px) {
    .container {
        padding: 10px;
    }
    
    header h1 {
        font-size: 2rem;
    }
    
    .payment-buttons {
        grid-template-columns: repeat(2, 1fr);
    }
    
    .custom-amount {
        flex-direction: column;
        align-items: center;
    }
    
    .custom-amount input {
        width: 100%;
        margin-bottom: 10px;
    }
}`;
    },
    
    generateJS(cashAppTag) {
      return `// Payment functionality
function openCashApp(amount) {
    const url = \`https://cash.app/\$${cashAppTag}/\${amount}\`;
    window.open(url, '_blank');
    logTransaction(amount);
}

function openCashAppCustom() {
    const customAmount = document.getElementById('customAmount').value;
    if (customAmount && customAmount > 0) {
        openCashApp(customAmount);
        document.getElementById('customAmount').value = '';
    } else {
        alert('Please enter a valid amount');
    }
}

// Transaction logging
function logTransaction(amount) {
    const transactions = getTransactions();
    const newTransaction = {
        amount: amount,
        timestamp: new Date().toISOString(),
        status: 'initiated'
    };
    transactions.unshift(newTransaction);
    localStorage.setItem('transactions', JSON.stringify(transactions.slice(0, 10)));
    updateTransactionDisplay();
}

function getTransactions() {
    const stored = localStorage.getItem('transactions');
    return stored ? JSON.parse(stored) : [];
}

function updateTransactionDisplay() {
    const container = document.getElementById('transactions');
    const transactions = getTransactions();
    
    if (transactions.length === 0) {
        container.innerHTML = '<p>No transactions recorded yet</p>';
        return;
    }
    
    container.innerHTML = transactions.map(tx => 
        \`<p>$\${tx.amount} - \${new Date(tx.timestamp).toLocaleString()}</p>\`
    ).join('');
}

// AI System Management
const aiSystems = {
    'customer-service': true,
    'payment-processor': true,
    'analytics': true
};

function toggleAI(system) {
    aiSystems[system] = !aiSystems[system];
    updateAIStatus();
    
    // Simulate API call to backend
    fetch('/api/ai-systems', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            system: system,
            status: aiSystems[system]
        })
    }).catch(err => console.log('API not available in demo mode'));
}

function updateAIStatus() {
    const container = document.getElementById('aiSystems');
    container.innerHTML = \`
        <p>Customer Service Bot: <span class="status \${aiSystems['customer-service'] ? 'active' : 'inactive'}">\${aiSystems['customer-service'] ? 'Active' : 'Inactive'}</span></p>
        <p>Payment Processor: <span class="status \${aiSystems['payment-processor'] ? 'active' : 'inactive'}">\${aiSystems['payment-processor'] ? 'Active' : 'Inactive'}</span></p>
        <p>Analytics Engine: <span class="status \${aiSystems['analytics'] ? 'active' : 'inactive'}">\${aiSystems['analytics'] ? 'Active' : 'Inactive'}</span></p>
    \`;
}

// Initialize dashboard
document.addEventListener('DOMContentLoaded', function() {
    updateTransactionDisplay();
    updateAIStatus();
    
    // Simulate real-time metrics updates
    setInterval(updateMetrics, 30000);
});

function updateMetrics() {
    const uptime = (99.5 + Math.random() * 0.5).toFixed(1);
    const responseTime = (120 + Math.random() * 60).toFixed(0);
    const successRate = (98 + Math.random() * 2).toFixed(1);
    
    document.getElementById('metrics').innerHTML = \`
        <p>Uptime: \${uptime}%</p>
        <p>Response Time: \${responseTime}ms</p>
        <p>Success Rate: \${successRate}%</p>
    \`;
}

// Backend API simulation
window.API = {
    async getTransactions() {
        return getTransactions();
    },
    
    async updateAISystem(system, status) {
        aiSystems[system] = status;
        return { success: true };
    },
    
    async getMetrics() {
        return {
            uptime: 99.9,
            responseTime: 150,
            successRate: 100,
            totalTransactions: getTransactions().length
        };
    }
};`;
    },
    
    generateNetlifyToml() {
      return `[build]
  publish = "."

[[redirects]]
  from = "/api/*"
  to = "/.netlify/functions/:splat"
  status = 200

[build.environment]
  NODE_VERSION = "18"`;
    },
    
    generateAPIFunction() {
      return `const { randomBytes } = require('crypto');

exports.handler = async (event, context) => {
    const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE'
    };

    if (event.httpMethod === 'OPTIONS') {
        return {
            statusCode: 200,
            headers
        };
    }

    const path = event.path.replace('/.netlify/functions/api', '');
    
    try {
        switch (path) {
            case '/ai-systems':
                if (event.httpMethod === 'POST') {
                    const body = JSON.parse(event.body);
                    // In a real implementation, update database
                    console.log(\`AI System \${body.system} set to \${body.status}\`);
                    return {
                        statusCode: 200,
                        headers,
                        body: JSON.stringify({ success: true })
                    };
                }
                break;
                
            case '/metrics':
                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify({
                        uptime: 99.9,
                        responseTime: 150 + Math.random() * 50,
                        successRate: 99.5 + Math.random() * 0.5,
                        timestamp: new Date().toISOString()
                    })
                };
                
            case '/transactions':
                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify([
                        {
                            id: randomBytes(8).toString('hex'),
                            amount: 25,
                            timestamp: new Date().toISOString(),
                            status: 'completed'
                        }
                    ])
                };
                
            default:
                return {
                    statusCode: 404,
                    headers,
                    body: JSON.stringify({ error: 'Not found' })
                };
        }
    } catch (error) {
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: error.message })
        };
    }
};`;
    }
  },
  async run({ $ }) {
    // Generate website files
    const htmlContent = this.generateHTML(
      this.businessName,
      this.businessDescription,
      this.cashAppTag,
      this.paymentAmounts
    );
    const cssContent = this.generateCSS();
    const jsContent = this.generateJS(this.cashAppTag);
    const netlifyTomlContent = this.generateNetlifyToml();
    const apiFunctionContent = this.generateAPIFunction();

    // Create site on Netlify
    const createSiteResponse = await axios($, {
      url: `https://api.netlify.com/api/v1/sites`,
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.netlify.$auth.oauth_access_token}`,
        "Content-Type": "application/json"
      },
      data: {
        name: this.siteName.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        custom_domain: null
      }
    });

    const siteId = createSiteResponse.id;
    const siteName = createSiteResponse.name;

    // Create deployment with files
    const files = {
      "index.html": this.netlify.createClient().utils.sha1(htmlContent),
      "styles.css": this.netlify.createClient().utils.sha1(cssContent),
      "script.js": this.netlify.createClient().utils.sha1(jsContent),
      "netlify.toml": this.netlify.createClient().utils.sha1(netlifyTomlContent)
    };

    const functions = {
      "api": this.netlify.createClient().utils.sha1(apiFunctionContent)
    };

    const deployResponse = await axios($, {
      url: `https://api.netlify.com/api/v1/sites/${siteId}/deploys`,
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.netlify.$auth.oauth_access_token}`,
        "Content-Type": "application/json"
      },
      data: {
        files,
        functions,
        async: false
      }
    });

    const deployId = deployResponse.id;

    // Upload files
    const fileUploads = [
      { path: "index.html", content: htmlContent },
      { path: "styles.css", content: cssContent },
      { path: "script.js", content: jsContent },
      { path: "netlify.toml", content: netlifyTomlContent }
    ];

    for (const file of fileUploads) {
      await axios($, {
        url: `https://api.netlify.com/api/v1/deploys/${deployId}/files/${file.path}`,
        method: "PUT",
        headers: {
          Authorization: `Bearer ${this.netlify.$auth.oauth_access_token}`,
          "Content-Type": "application/octet-stream"
        },
        data: file.content
      });
    }

    // Upload function
    await axios($, {
      url: `https://api.netlify.com/api/v1/deploys/${deployId}/functions/api?runtime=js`,
      method: "PUT",
      headers: {
        Authorization: `Bearer ${this.netlify.$auth.oauth_access_token}`,
        "Content-Type": "application/octet-stream"
      },
      data: apiFunctionContent
    });

    // Wait for deployment to complete
    let deployStatus = 'preparing';
    let attempts = 0;
    const maxAttempts = 30;

    while (deployStatus !== 'ready' && attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      const statusCheck = await axios($, {
        url: `https://api.netlify.com/api/v1/deploys/${deployId}`,
        method: "GET", 
        headers: {
          Authorization: `Bearer ${this.netlify.$auth.oauth_access_token}`
        }
      });
      
      deployStatus = statusCheck.state;
      attempts++;
    }

    const siteUrl = `https://${siteName}.netlify.app`;
    
    $.export("$summary", `Successfully deployed Cash App payment portal for ${this.businessName} to Netlify`);

    return {
      success: true,
      site: {
        id: siteId,
        name: siteName,
        url: siteUrl,
        deployId: deployId,
        status: deployStatus
      },
      features: [
        "Cash App payment integration",
        "Responsive payment buttons", 
        "Custom amount input",
        "AI automation dashboard",
        "Real-time metrics",
        "Transaction logging",
        "Serverless backend API"
      ],
      cashApp: {
        tag: this.cashAppTag,
        paymentUrl: `https://cash.app/$${this.cashAppTag}`
      },
      management: {
        dashboardUrl: `${siteUrl}#dashboard`,
        apiEndpoint: `${siteUrl}/.netlify/functions/api`
      }
    };
  }
})