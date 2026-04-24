// Configuration
const CONFIG = {
    API_URL: 'http://localhost:5678/webhook/support',
    REFRESH_INTERVAL: 30000, // 30 seconds
    COLORS: {
        background: '#1a1a1a',
        text: '#ffffff',
        green: '#00ff88',
        red: '#ff4444',
        yellow: '#ffaa00',
        blue: '#0088ff',
        purple: '#8800ff',
        cyan: '#00ffff',
        magenta: '#ff00ff',
        neutral: '#a0a0a0'
    }
};

// State
let dashboardData = null;
let charts = {};
let refreshTimer = 30;
let refreshIntervalId = null;

// Mock Data (matches the user's specific JSON structure)
const MOCK_DATA = {
    "generated_at": new Date().toISOString(),
    "summary": {
        "total_tickets": 120,
        "auto_resolved": 95,
        "escalated_count": 25,
        "tickets_today": 8,
        "auto_resolution_rate": 79.2,
        "escalation_rate": 20.8
    },
    "sentiment_breakdown": {
        "Positive": 45,
        "Neutral": 38,
        "Negative": 37
    },
    "category_breakdown": {
        "billing": 30,
        "technical": 50,
        "general": 25,
        "complaint": 15
    },
    "urgency_breakdown": {
        "low": 40,
        "medium": 45,
        "high": 25,
        "critical": 10
    },
    "trend_last_7_days": {
        "2025-01-15": 12,
        "2025-01-16": 18,
        "2025-01-17": 9,
        "2025-01-18": 22,
        "2025-01-19": 15,
        "2025-01-20": 11,
        "2025-01-21": 8
    },
    "recent_10_tickets": [
        { "ticket_id": "TKT-001", "timestamp": "2025-01-21T10:30:00Z", "category": "billing", "sentiment": "Negative", "urgency": "high", "escalated": true, "resolution_type": "escalated_to_human" },
        { "ticket_id": "TKT-002", "timestamp": "2025-01-21T11:15:00Z", "category": "technical", "sentiment": "Positive", "urgency": "low", "escalated": false, "resolution_type": "auto_resolved" },
        { "ticket_id": "TKT-003", "timestamp": "2025-01-21T12:00:00Z", "category": "technical", "sentiment": "Neutral", "urgency": "medium", "escalated": false, "resolution_type": "auto_resolved" },
        { "ticket_id": "TKT-004", "timestamp": "2025-01-21T12:45:00Z", "category": "general", "sentiment": "Positive", "urgency": "low", "escalated": false, "resolution_type": "auto_resolved" },
        { "ticket_id": "TKT-005", "timestamp": "2025-01-21T13:30:00Z", "category": "billing", "sentiment": "Negative", "urgency": "critical", "escalated": true, "resolution_type": "escalated_to_human" },
        { "ticket_id": "TKT-006", "timestamp": "2025-01-21T14:15:00Z", "category": "complaint", "sentiment": "Negative", "urgency": "high", "escalated": true, "resolution_type": "escalated_to_human" },
        { "ticket_id": "TKT-007", "timestamp": "2025-01-21T15:00:00Z", "category": "technical", "sentiment": "Positive", "urgency": "medium", "escalated": false, "resolution_type": "auto_resolved" },
        { "ticket_id": "TKT-008", "timestamp": "2025-01-21T15:45:00Z", "category": "general", "sentiment": "Neutral", "urgency": "low", "escalated": false, "resolution_type": "auto_resolved" },
        { "ticket_id": "TKT-009", "timestamp": "2025-01-21T16:30:00Z", "category": "billing", "sentiment": "Positive", "urgency": "low", "escalated": false, "resolution_type": "auto_resolved" },
        { "ticket_id": "TKT-010", "timestamp": "2025-01-21T17:15:00Z", "category": "technical", "sentiment": "Neutral", "urgency": "high", "escalated": false, "resolution_type": "auto_resolved" }
    ]
};

// Initialize Dashboard
async function init() {
    startClock();
    await fetchData();
    startRefreshTimer();
    
    document.getElementById('manual-refresh').addEventListener('click', () => {
        fetchData();
        resetTimer();
    });

    // Modal Listeners
    const modal = document.getElementById('ticket-modal');
    const openBtn = document.getElementById('open-modal');
    const closeBtn = document.getElementById('close-modal');
    const cancelBtn = document.getElementById('cancel-ticket');
    const form = document.getElementById('ticket-form');

    const toggleModal = (show) => {
        modal.classList.toggle('active', show);
        if (show) form.reset();
    };

    openBtn.addEventListener('click', () => toggleModal(true));
    closeBtn.addEventListener('click', () => toggleModal(false));
    cancelBtn.addEventListener('click', () => toggleModal(false));

    // Handle Form Submit
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('submit-ticket');
        
        const data = {
            category: document.getElementById('ticket-category').value,
            urgency: document.getElementById('ticket-urgency').value,
            sentiment: document.getElementById('ticket-sentiment').value,
            resolution_type: document.getElementById('ticket-resolution').value,
            escalated: document.getElementById('ticket-escalated').checked,
            timestamp: new Date().toISOString()
        };

        submitBtn.classList.add('btn-loading');
        submitBtn.textContent = 'Processing...';

        try {
            const success = await submitTicket(data);
            if (success) {
                showNotification('Ticket created and synced to Supabase!', 'success');
                toggleModal(false);
                await fetchData(); // Refresh dashboard
            } else {
                throw new Error('Submission failed');
            }
        } catch (error) {
            showNotification('Error: Could not sync with n8n/Supabase.', 'error');
        } finally {
            submitBtn.classList.remove('btn-loading');
            submitBtn.textContent = 'Create Ticket';
        }
    });
}

// POST Data to n8n
async function submitTicket(data) {
    try {
        const response = await fetch(CONFIG.API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        if (!response.ok) return false;
        return true;
    } catch (error) {
        console.error('Submission error:', error);
        return false;
    }
}

// Notification Helper
function showNotification(message, type = 'success') {
    const note = document.getElementById('notification');
    note.textContent = message;
    note.style.borderColor = type === 'success' ? CONFIG.COLORS.green : CONFIG.COLORS.red;
    note.style.color = type === 'success' ? CONFIG.COLORS.green : CONFIG.COLORS.red;
    note.classList.remove('hidden');
    
    setTimeout(() => {
        note.classList.add('hidden');
    }, 4000);
}

// Fetch Data with Fallback
async function fetchData() {
    const badge = document.getElementById('data-source-badge');
    try {
        const response = await fetch(CONFIG.API_URL, { timeout: 5000 });
        if (!response.ok) throw new Error('Network response was not ok');
        dashboardData = await response.json();
        badge.textContent = 'Live Data';
        badge.style.borderColor = CONFIG.COLORS.green;
        badge.style.color = CONFIG.COLORS.green;
        badge.style.background = 'rgba(0, 255, 136, 0.1)';
    } catch (error) {
        console.warn('Using mock data due to error:', error);
        dashboardData = MOCK_DATA;
        badge.textContent = 'Mock Data (Webhook Offline)';
        badge.style.borderColor = CONFIG.COLORS.yellow;
        badge.style.color = CONFIG.COLORS.yellow;
        badge.style.background = 'rgba(255, 170, 0, 0.1)';
    }
    
    updateDashboard();
}

// Update UI
function updateDashboard() {
    if (!dashboardData) return;

    // Update KPIs
    updateKPI('total-tickets', dashboardData.summary.total_tickets);
    updateKPI('auto-resolved', dashboardData.summary.auto_resolved);
    updateKPI('escalated', dashboardData.summary.escalated_count);
    updateKPI('overall-res-rate', dashboardData.summary.auto_resolution_rate.toFixed(1) + '%');
    updateKPI('today-tickets', dashboardData.summary.tickets_today);
    
    document.getElementById('auto-res-rate').textContent = dashboardData.summary.auto_resolution_rate.toFixed(1) + '% rate';
    document.getElementById('escalation-rate').textContent = dashboardData.summary.escalation_rate.toFixed(1) + '% rate';

    // Update Charts
    renderSentimentChart(dashboardData.sentiment_breakdown);
    renderCategoryChart(dashboardData.category_breakdown);
    renderUrgencyChart(dashboardData.urgency_breakdown);
    renderTrendChart(dashboardData.trend_last_7_days);

    // Update Table
    renderTable(dashboardData.recent_10_tickets);
}

function updateKPI(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

// Chart Renderers
function renderSentimentChart(data) {
    const ctx = document.getElementById('sentimentChart').getContext('2d');
    if (charts.sentiment) charts.sentiment.destroy();

    charts.sentiment = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: Object.keys(data),
            datasets: [{
                data: Object.values(data),
                backgroundColor: [CONFIG.COLORS.green, CONFIG.COLORS.neutral, CONFIG.COLORS.red],
                borderWidth: 0,
                hoverOffset: 10
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { color: CONFIG.COLORS.text, padding: 20 } }
            },
            cutout: '70%'
        }
    });
}

function renderCategoryChart(data) {
    const ctx = document.getElementById('categoryChart').getContext('2d');
    if (charts.category) charts.category.destroy();

    charts.category = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: Object.keys(data).map(k => k.charAt(0).toUpperCase() + k.slice(1)),
            datasets: [{
                label: 'Tickets',
                data: Object.values(data),
                backgroundColor: [CONFIG.COLORS.blue, CONFIG.COLORS.purple, CONFIG.COLORS.cyan, CONFIG.COLORS.magenta],
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: CONFIG.COLORS.neutral } },
                y: { grid: { display: false }, ticks: { color: CONFIG.COLORS.text } }
            }
        }
    });
}

function renderUrgencyChart(data) {
    const ctx = document.getElementById('urgencyChart').getContext('2d');
    if (charts.urgency) charts.urgency.destroy();

    charts.urgency = new Chart(ctx, {
        type: 'polarArea',
        data: {
            labels: Object.keys(data).map(k => k.charAt(0).toUpperCase() + k.slice(1)),
            datasets: [{
                data: Object.values(data),
                backgroundColor: [
                    'rgba(0, 255, 136, 0.6)', // Low
                    'rgba(0, 136, 255, 0.6)', // Medium
                    'rgba(255, 170, 0, 0.6)', // High
                    'rgba(255, 68, 68, 0.6)'  // Critical
                ],
                borderColor: 'rgba(255,255,255,0.1)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { color: CONFIG.COLORS.text, padding: 15 } }
            },
            scales: {
                r: {
                    grid: { color: 'rgba(255,255,255,0.1)' },
                    ticks: { display: false }
                }
            }
        }
    });
}

function renderTrendChart(data) {
    const ctx = document.getElementById('trendChart').getContext('2d');
    if (charts.trend) charts.trend.destroy();

    const gradient = ctx.createLinearGradient(0, 0, 0, 300);
    gradient.addColorStop(0, 'rgba(0, 136, 255, 0.4)');
    gradient.addColorStop(1, 'rgba(0, 136, 255, 0)');

    charts.trend = new Chart(ctx, {
        type: 'line',
        data: {
            labels: Object.keys(data),
            datasets: [{
                label: 'Tickets Received',
                data: Object.values(data),
                borderColor: CONFIG.COLORS.blue,
                borderWidth: 3,
                backgroundColor: gradient,
                fill: true,
                tension: 0.4,
                pointBackgroundColor: CONFIG.COLORS.blue,
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: CONFIG.COLORS.neutral } },
                y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: CONFIG.COLORS.neutral }, beginAtZero: true }
            }
        }
    });
}

// Table Renderer
function renderTable(tickets) {
    const tbody = document.getElementById('ticketsBody');
    tbody.innerHTML = '';

    tickets.forEach(ticket => {
        const tr = document.createElement('tr');
        const time = new Date(ticket.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        tr.innerHTML = `
            <td>#${ticket.ticket_id}</td>
            <td>${time}</td>
            <td style="text-transform: capitalize;">${ticket.category}</td>
            <td><span class="sentiment-tag sentiment-${ticket.sentiment}">${ticket.sentiment}</span></td>
            <td style="text-transform: capitalize;">${ticket.urgency}</td>
            <td>${ticket.escalated ? '<span class="escalated-badge">ESCALATED</span>' : '<span style="color:var(--text-secondary)">No</span>'}</td>
            <td style="text-transform: capitalize;">${ticket.resolution_type.replace(/_/g, ' ')}</td>
        `;
        tbody.appendChild(tr);
    });
}

// Utilities
function startClock() {
    function updateClock() {
        const now = new Date();
        document.getElementById('live-clock').textContent = now.toLocaleTimeString();
    }
    updateClock();
    setInterval(updateClock, 1000);
}

function startRefreshTimer() {
    refreshIntervalId = setInterval(() => {
        refreshTimer--;
        document.getElementById('refresh-timer').textContent = `Refreshing in ${refreshTimer}s`;
        
        if (refreshTimer <= 0) {
            fetchData();
            resetTimer();
        }
    }, 1000);
}

function resetTimer() {
    refreshTimer = 30;
    document.getElementById('refresh-timer').textContent = `Refreshing in ${refreshTimer}s`;
}

// Run app
window.addEventListener('DOMContentLoaded', init);
