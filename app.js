/* ==========================================================================
   ResolveHub OCMS — Main Application Controller (Pure Vanilla JavaScript)
   ========================================================================== */

(function () {
    "use strict";

    const { SLA_HOURS, STATUS_ORDER, CATEGORY_MAP, DEPARTMENTS, FAQS, StorageManager } = window.OCMS_DATA;
    const Charts = window.OCMS_CHARTS;

    const VIEW_META = {
        dashboard: { title: "Dashboard Overview", subtitle: "Real-time grievance tracking, SLA monitoring, and resolution analytics" },
        submit: { title: "Submit a Complaint", subtitle: "Lodge a new grievance with automatic department routing and SLA tracking" },
        track: { title: "Track Complaint Status", subtitle: "Inspect real-time progress timeline, officer remarks, and SLA compliance" },
        complaints: { title: "Complaints Directory", subtitle: "Search, filter, manage, and export all submitted grievance records" },
        analytics: { title: "Analytics & Reports", subtitle: "Visual distribution metrics, trends, and department performance KPIs" },
        departments: { title: "Departments & SLA Policy", subtitle: "Nodal grievance officers, category mapping, and SLA turnaround targets" },
        help: { title: "Help Center & FAQ", subtitle: "User manual, workflow rules, and offline storage documentation" }
    };

    const state = {
        activeView: "dashboard",
        complaints: [],
        users: [],
        session: null,
        notifications: [],
        currentPage: 1,
        pageSize: 7,
        pendingAttachment: null,
        activeTrackId: null,
        confirmCallback: null
    };

    /* ----------------------------------------------------------------------
       Utility Helpers
       ---------------------------------------------------------------------- */
    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function formatDateTime(iso) {
        if (!iso) return "—";
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        return d.toLocaleString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function statusClass(status) {
        return "badge-" + String(status || "Pending").toLowerCase().replace(/\s+/g, "-");
    }

    function priorityClass(priority) {
        return "badge-" + String(priority || "Medium").toLowerCase();
    }

    function isActiveStatus(status) {
        return status !== "Resolved" && status !== "Closed" && status !== "Rejected";
    }

    function getSlaState(complaint) {
        if (!isActiveStatus(complaint.status)) {
            return { label: "Completed", breached: false, warning: false };
        }
        const due = new Date(complaint.slaDueAt).getTime();
        const now = Date.now();
        const diffHrs = (due - now) / (1000 * 60 * 60);
        if (diffHrs < 0) {
            return { label: "SLA Breached (" + Math.abs(Math.round(diffHrs)) + "h over)", breached: true, warning: false };
        }
        if (diffHrs <= 6) {
            return { label: "Due in " + Math.max(1, Math.round(diffHrs)) + "h", breached: false, warning: true };
        }
        return { label: Math.round(diffHrs) + "h left", breached: false, warning: false };
    }

    function showToast(message, type) {
        const container = document.getElementById("toastContainer");
        const toast = document.createElement("div");
        toast.className = "toast " + (type || "info");
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => {
            toast.remove();
        }, 3800);
    }

    function openConfirmModal(title, message, onProceed) {
        document.getElementById("confirmModalTitle").textContent = title;
        document.getElementById("confirmModalMessage").textContent = message;
        state.confirmCallback = onProceed;
        document.getElementById("confirmModalBackdrop").classList.remove("hidden");
    }

    function closeConfirmModal() {
        document.getElementById("confirmModalBackdrop").classList.add("hidden");
        state.confirmCallback = null;
    }

    function addNotification(ticketId, title) {
        const entry = {
            id: "N-" + Date.now(),
            ticketId,
            title,
            time: new Date().toISOString(),
            unread: true
        };
        state.notifications.unshift(entry);
        StorageManager.saveNotifications(state.notifications);
        renderNotifications();
    }

    function generateTicketId() {
        const year = new Date().getFullYear();
        let maxNum = 1000;
        state.complaints.forEach((c) => {
            const match = String(c.id).match(/OCMS-\d{4}-(\d+)/);
            if (match) {
                const n = parseInt(match[1], 10);
                if (n > maxNum) maxNum = n;
            }
        });
        return `OCMS-${year}-${maxNum + 1}`;
    }

    /* ----------------------------------------------------------------------
       Theme & Navigation
       ---------------------------------------------------------------------- */
    function applyTheme(theme) {
        document.documentElement.setAttribute("data-theme", theme);
        StorageManager.saveTheme(theme);
        if (state.activeView === "analytics") {
            renderAnalytics();
        }
    }

    function switchView(viewName) {
        if (!VIEW_META[viewName]) viewName = "dashboard";
        state.activeView = viewName;
        if (window.location.hash !== "#" + viewName) {
            history.replaceState(null, "", "#" + viewName);
        }

        document.querySelectorAll(".view").forEach((el) => el.classList.remove("active"));
        const target = document.getElementById("view-" + viewName);
        if (target) target.classList.add("active");

        document.querySelectorAll(".nav-item").forEach((btn) => {
            btn.classList.toggle("active", btn.getAttribute("data-view") === viewName);
        });

        document.getElementById("pageTitle").textContent = VIEW_META[viewName].title;
        document.getElementById("pageSubtitle").textContent = VIEW_META[viewName].subtitle;

        // Close mobile drawer
        document.getElementById("sidebar").classList.remove("open");
        document.getElementById("sidebarBackdrop").classList.add("hidden");

        if (viewName === "dashboard") renderDashboard();
        else if (viewName === "complaints") renderDirectory();
        else if (viewName === "analytics") renderAnalytics();
        else if (viewName === "departments") renderDepartments();
        else if (viewName === "track") renderTrackChips();
        else if (viewName === "submit") prefillSubmitUser();
    }

    /* ----------------------------------------------------------------------
       Session & Role UI
       ---------------------------------------------------------------------- */
    function renderSessionUI() {
        const user = state.session;
        const initials = user.name
            .split(/\s+/)
            .map((p) => p[0])
            .join("")
            .slice(0, 2)
            .toUpperCase();

        document.getElementById("sessionAvatar").textContent = initials || "U";
        document.getElementById("sessionUserName").textContent = user.name;
        document.getElementById("sessionUserRole").textContent = user.roleLabel || user.role;

        document.querySelectorAll(".role-pill").forEach((pill) => {
            pill.classList.toggle("active", pill.getAttribute("data-quick-role") === user.role);
        });

        const permMsg =
            user.role === "admin"
                ? "Full system control: assign departments, update statuses, escalate, and delete tickets."
                : user.role === "officer"
                ? "Department Officer mode: manage statuses, post investigation remarks, and resolve assigned tickets."
                : "Citizen mode: submit complaints, track progress, reply to officers, and rate resolved tickets.";

        document.getElementById("roleContextText").innerHTML =
            `Signed in as <strong>${escapeHtml(user.name)} (${escapeHtml(user.roleLabel || user.role)})</strong> — ${permMsg}`;
    }

    function switchToRole(roleKey) {
        const match = state.users.find((u) => u.role === roleKey) || state.users[0];
        state.session = match;
        StorageManager.saveSession(match);
        renderSessionUI();
        renderAllViews();
        showToast(`Switched active view to ${match.roleLabel}`, "info");
    }

    /* ----------------------------------------------------------------------
       Notifications
       ---------------------------------------------------------------------- */
    function renderNotifications() {
        const unreadCount = state.notifications.filter((n) => n.unread).length;
        const badge = document.getElementById("notifBadge");
        badge.textContent = unreadCount;
        badge.classList.toggle("hidden", unreadCount === 0);

        const list = document.getElementById("notifList");
        if (state.notifications.length === 0) {
            list.innerHTML = `<div class="empty-state">No notifications yet.</div>`;
            return;
        }
        list.innerHTML = state.notifications
            .map(
                (n) => `
                <div class="notif-item ${n.unread ? "unread" : ""}" data-notif-ticket="${escapeHtml(n.ticketId)}" data-notif-id="${escapeHtml(n.id)}">
                    <div class="notif-item-title">${escapeHtml(n.title)}</div>
                    <div class="notif-item-time">${formatDateTime(n.time)}</div>
                </div>`
            )
            .join("");
    }

    /* ----------------------------------------------------------------------
       Dashboard View
       ---------------------------------------------------------------------- */
    function computeMetrics() {
        const list = state.complaints;
        const total = list.length;
        const open = list.filter((c) => isActiveStatus(c.status)).length;
        const resolved = list.filter((c) => c.status === "Resolved" || c.status === "Closed").length;
        const escalated = list.filter((c) => c.status === "Escalated").length;
        const criticalOpen = list.filter((c) => c.priority === "Critical" && isActiveStatus(c.status)).length;
        const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;

        const rated = list.filter((c) => typeof c.rating === "number" && c.rating > 0);
        const avgRating = rated.length > 0 ? (rated.reduce((s, c) => s + c.rating, 0) / rated.length).toFixed(1) : "—";

        let totalResHrs = 0;
        let resCount = 0;
        list.forEach((c) => {
            if (c.status === "Resolved" || c.status === "Closed") {
                const diff = (new Date(c.updatedAt) - new Date(c.createdAt)) / (1000 * 60 * 60);
                if (diff >= 0) {
                    totalResHrs += diff;
                    resCount++;
                }
            }
        });
        const avgResHours = resCount > 0 ? Math.round(totalResHrs / resCount) : 0;

        return { total, open, resolved, escalated, criticalOpen, resolutionRate, avgRating, avgResHours };
    }

    function renderDashboard() {
        const m = computeMetrics();
        document.getElementById("navOpenBadge").textContent = m.open;

        document.getElementById("heroMiniMetrics").innerHTML = `
            <div class="hero-mini-box"><div class="hero-mini-val">${m.total}</div><div class="hero-mini-lbl">Total Tickets</div></div>
            <div class="hero-mini-box"><div class="hero-mini-val">${m.open}</div><div class="hero-mini-lbl">Active Open</div></div>
            <div class="hero-mini-box"><div class="hero-mini-val">${m.resolutionRate}%</div><div class="hero-mini-lbl">Resolution Rate</div></div>
            <div class="hero-mini-box"><div class="hero-mini-val">${m.avgRating} ★</div><div class="hero-mini-lbl">Citizen CSAT</div></div>
        `;

        document.getElementById("dashboardKpiGrid").innerHTML = `
            <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Total Complaints</span><span class="badge badge-assigned">All Time</span></div>
                <div class="kpi-value">${m.total}</div>
                <div class="kpi-foot">Across ${Object.keys(CATEGORY_MAP).length} service categories</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Pending & Active</span><span class="badge badge-in-progress">In Queue</span></div>
                <div class="kpi-value">${m.open}</div>
                <div class="kpi-foot">${m.criticalOpen} critical priority active</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Resolved & Closed</span><span class="badge badge-resolved">${m.resolutionRate}%</span></div>
                <div class="kpi-value">${m.resolved}</div>
                <div class="kpi-foot">Avg turnaround: ${m.avgResHours}h</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Escalated Cases</span><span class="badge badge-escalated">Priority</span></div>
                <div class="kpi-value">${m.escalated}</div>
                <div class="kpi-foot">Satisfaction score: ${m.avgRating} / 5.0</div>
            </div>
        `;

        const recent = [...state.complaints]
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
            .slice(0, 6);

        const tbody = document.getElementById("recentComplaintsBody");
        if (recent.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No complaints submitted yet.</td></tr>`;
        } else {
            tbody.innerHTML = recent
                .map((c) => {
                    const displayReporter = c.anonymous && state.session.role === "citizen" ? "Anonymous Reporter" : c.name;
                    return `
                    <tr>
                        <td><span class="ticket-id-chip">${escapeHtml(c.id)}</span></td>
                        <td>
                            <div class="cell-title">${escapeHtml(c.subject)}</div>
                            <div class="cell-sub">${escapeHtml(displayReporter)} • ${escapeHtml(c.department)}</div>
                        </td>
                        <td>${escapeHtml(c.category)}</td>
                        <td><span class="badge ${priorityClass(c.priority)}">${escapeHtml(c.priority)}</span></td>
                        <td><span class="badge ${statusClass(c.status)}">${escapeHtml(c.status)}</span></td>
                        <td><button class="btn btn-secondary btn-sm" data-open-ticket="${escapeHtml(c.id)}">Manage</button></td>
                    </tr>`;
                })
                .join("");
        }

        // SLA Alerts
        const alerts = state.complaints.filter((c) => {
            if (!isActiveStatus(c.status)) return false;
            const sla = getSlaState(c);
            return c.priority === "Critical" || c.status === "Escalated" || sla.breached || sla.warning;
        });

        document.getElementById("slaAlertCount").textContent = alerts.length;
        const alertEl = document.getElementById("slaAlertsList");
        if (alerts.length === 0) {
            alertEl.innerHTML = `<div class="empty-state">All active tickets are within SLA targets.</div>`;
        } else {
            alertEl.innerHTML = alerts
                .slice(0, 4)
                .map((c) => {
                    const sla = getSlaState(c);
                    return `
                    <div class="alert-item" data-open-ticket="${escapeHtml(c.id)}">
                        <div class="alert-item-top">
                            <span class="ticket-id-chip">${escapeHtml(c.id)}</span>
                            <span class="badge ${sla.breached ? "badge-danger" : priorityClass(c.priority)}">${escapeHtml(sla.label)}</span>
                        </div>
                        <div class="alert-item-title">${escapeHtml(c.subject)}</div>
                        <div class="alert-item-meta">${escapeHtml(c.department)} • ${escapeHtml(c.assignedOfficer)}</div>
                    </div>`;
                })
                .join("");
        }

        // Status Bars
        const barColors = {
            "Pending": "#f59e0b",
            "Assigned": "#0284c7",
            "In Progress": "#2563eb",
            "Escalated": "#7c3aed",
            "Resolved": "#16a34a",
            "Closed": "#64748b",
            "Rejected": "#dc2626"
        };
        const statusBars = document.getElementById("dashboardStatusBars");
        statusBars.innerHTML = STATUS_ORDER.map((st) => {
            const count = state.complaints.filter((c) => c.status === st).length;
            const pct = state.complaints.length ? Math.round((count / state.complaints.length) * 100) : 0;
            return `
            <div class="status-bar-row">
                <div class="status-bar-labels"><span>${st}</span><span>${count} (${pct}%)</span></div>
                <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${barColors[st]}"></div></div>
            </div>`;
        }).join("");
    }

    /* ----------------------------------------------------------------------
       Submit Complaint View
       ---------------------------------------------------------------------- */
    function initCategoryDropdowns() {
        const cmpCat = document.getElementById("cmpCategory");
        const filterCat = document.getElementById("filterCategory");
        const categories = Object.keys(CATEGORY_MAP);

        categories.forEach((cat) => {
            const opt1 = document.createElement("option");
            opt1.value = cat;
            opt1.textContent = cat;
            cmpCat.appendChild(opt1);

            const opt2 = document.createElement("option");
            opt2.value = cat;
            opt2.textContent = cat;
            filterCat.appendChild(opt2);
        });

        cmpCat.addEventListener("change", () => {
            const subSel = document.getElementById("cmpSubCategory");
            subSel.innerHTML = `<option value="">-- Select Sub-Category --</option>`;
            const info = CATEGORY_MAP[cmpCat.value];
            if (info) {
                info.subCategories.forEach((sub) => {
                    const opt = document.createElement("option");
                    opt.value = sub;
                    opt.textContent = sub;
                    subSel.appendChild(opt);
                });
            }
        });

        document.getElementById("cmpPriority").addEventListener("change", (e) => {
            const hrs = SLA_HOURS[e.target.value];
            document.getElementById("slaPreviewPill").textContent = hrs ? `SLA Target: ${hrs} Hours` : "SLA Target: Select Priority";
        });

        document.getElementById("cmpDescription").addEventListener("input", (e) => {
            document.getElementById("descCharCounter").textContent = `${e.target.value.length} / 1500`;
        });

        // Default incident date to today
        document.getElementById("cmpIncidentDate").value = new Date().toISOString().slice(0, 10);
    }

    function prefillSubmitUser() {
        const nameEl = document.getElementById("cmpName");
        const emailEl = document.getElementById("cmpEmail");
        if (state.session && state.session.role === "citizen") {
            if (!nameEl.value) nameEl.value = state.session.name;
            if (!emailEl.value) emailEl.value = state.session.email;
        }
    }

    function handleAttachmentInput(e) {
        const file = e.target.files[0];
        const preview = document.getElementById("attachmentPreview");
        if (!file) {
            state.pendingAttachment = null;
            preview.classList.add("hidden");
            preview.innerHTML = "";
            return;
        }
        if (file.size > 512000) {
            showToast("Attachment exceeds 500 KB limit for local storage.", "error");
            e.target.value = "";
            state.pendingAttachment = null;
            preview.classList.add("hidden");
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            state.pendingAttachment = {
                name: file.name,
                type: file.type,
                size: file.size,
                dataUrl: reader.result
            };
            preview.classList.remove("hidden");
            if (file.type.startsWith("image/")) {
                preview.innerHTML = `<img src="${reader.result}" alt="Attachment preview"><div><strong>${escapeHtml(file.name)}</strong><div class="cell-sub">${Math.round(file.size / 1024)} KB</div></div>`;
            } else {
                preview.innerHTML = `<div><strong>${escapeHtml(file.name)}</strong><div class="cell-sub">${Math.round(file.size / 1024)} KB • Ready to attach</div></div>`;
            }
        };
        reader.readAsDataURL(file);
    }

    function clearFormErrors() {
        document.querySelectorAll("#complaintForm .field-error").forEach((el) => {
            el.textContent = "";
        });
    }

    function handleComplaintSubmit(e) {
        e.preventDefault();
        clearFormErrors();

        const name = document.getElementById("cmpName").value.trim();
        const email = document.getElementById("cmpEmail").value.trim();
        const phone = document.getElementById("cmpPhone").value.trim();
        const reporterType = document.getElementById("cmpReporterType").value;
        const category = document.getElementById("cmpCategory").value;
        const subCategory = document.getElementById("cmpSubCategory").value;
        const priority = document.getElementById("cmpPriority").value;
        const incidentDate = document.getElementById("cmpIncidentDate").value;
        const location = document.getElementById("cmpLocation").value.trim() || "Not specified";
        const subject = document.getElementById("cmpSubject").value.trim();
        const description = document.getElementById("cmpDescription").value.trim();
        const anonymous = document.getElementById("cmpAnonymous").checked;

        let valid = true;
        if (name.length < 2) {
            document.getElementById("errName").textContent = "Please enter your full name.";
            valid = false;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            document.getElementById("errEmail").textContent = "Please enter a valid email address.";
            valid = false;
        }
        if (phone.replace(/\D/g, "").length < 7) {
            document.getElementById("errPhone").textContent = "Please enter a valid phone number.";
            valid = false;
        }
        if (!category) {
            document.getElementById("errCategory").textContent = "Select a complaint category.";
            valid = false;
        }
        if (!subCategory) {
            document.getElementById("errSubCategory").textContent = "Select a sub-category.";
            valid = false;
        }
        if (!priority) {
            document.getElementById("errPriority").textContent = "Select a priority level.";
            valid = false;
        }
        if (!incidentDate) {
            document.getElementById("errIncidentDate").textContent = "Select the incident date.";
            valid = false;
        }
        if (subject.length < 5) {
            document.getElementById("errSubject").textContent = "Subject must be at least 5 characters.";
            valid = false;
        }
        if (description.length < 20) {
            document.getElementById("errDescription").textContent = "Please provide at least 20 characters describing the issue.";
            valid = false;
        }
        if (!valid) {
            showToast("Please fix the highlighted validation errors.", "warning");
            return;
        }

        const route = CATEGORY_MAP[category] || CATEGORY_MAP["Other"];
        const nowIso = new Date().toISOString();
        const slaHours = SLA_HOURS[priority] || 48;
        const dueDate = new Date();
        dueDate.setHours(dueDate.getHours() + slaHours);

        const newTicket = {
            id: generateTicketId(),
            name,
            email,
            phone,
            reporterType,
            anonymous,
            category,
            subCategory,
            department: route.department,
            assignedOfficer: route.officer,
            priority,
            status: "Assigned",
            incidentDate,
            location,
            subject,
            description,
            createdAt: nowIso,
            updatedAt: nowIso,
            slaHours,
            slaDueAt: dueDate.toISOString(),
            attachment: state.pendingAttachment,
            rating: null,
            feedback: "",
            timeline: [
                { at: nowIso, actor: anonymous ? "Anonymous" : name, action: "Submitted", note: "Complaint lodged via portal." },
                { at: nowIso, actor: "System Auto-Router", action: "Assigned", note: `Auto-routed to ${route.department} (${route.officer}). SLA: ${slaHours} hours.` }
            ]
        };

        state.complaints.unshift(newTicket);
        StorageManager.saveComplaints(state.complaints);
        addNotification(newTicket.id, `New ${priority} ticket ${newTicket.id} routed to ${route.department}`);

        resetComplaintForm();
        renderAllViews();
        showSuccessModal(newTicket);
        showToast(`Complaint ${newTicket.id} submitted successfully!`, "success");
    }

    function resetComplaintForm() {
        document.getElementById("complaintForm").reset();
        clearFormErrors();
        document.getElementById("cmpSubCategory").innerHTML = `<option value="">-- Select Category First --</option>`;
        document.getElementById("slaPreviewPill").textContent = "SLA Target: Select Priority";
        document.getElementById("descCharCounter").textContent = "0 / 1500";
        document.getElementById("cmpIncidentDate").value = new Date().toISOString().slice(0, 10);
        state.pendingAttachment = null;
        const preview = document.getElementById("attachmentPreview");
        preview.classList.add("hidden");
        preview.innerHTML = "";
    }

    function showSuccessModal(ticket) {
        const body = document.getElementById("successModalBody");
        body.innerHTML = `
            <p>Your grievance has been logged and assigned to <strong>${escapeHtml(ticket.department)}</strong>.</p>
            <div class="detail-meta-grid" style="grid-template-columns:1fr 1fr;">
                <div class="detail-meta-item"><label>Ticket ID</label><span class="ticket-id-chip">${escapeHtml(ticket.id)}</span></div>
                <div class="detail-meta-item"><label>Assigned Officer</label><span>${escapeHtml(ticket.assignedOfficer)}</span></div>
                <div class="detail-meta-item"><label>Priority</label><span>${escapeHtml(ticket.priority)}</span></div>
                <div class="detail-meta-item"><label>SLA Deadline</label><span>${formatDateTime(ticket.slaDueAt)}</span></div>
            </div>
            <div class="modal-footer-actions">
                <button class="btn btn-secondary" id="copySuccessTicketBtn">Copy ID</button>
                <button class="btn btn-secondary" id="printSuccessTicketBtn">Print Receipt</button>
                <button class="btn btn-primary" id="trackSuccessTicketBtn">Track Now</button>
            </div>
        `;
        document.getElementById("successModalBackdrop").classList.remove("hidden");

        document.getElementById("copySuccessTicketBtn").onclick = () => {
            if (navigator.clipboard) navigator.clipboard.writeText(ticket.id);
            showToast("Copied " + ticket.id + " to clipboard", "success");
        };
        document.getElementById("printSuccessTicketBtn").onclick = () => printTicketReceipt(ticket);
        document.getElementById("trackSuccessTicketBtn").onclick = () => {
            document.getElementById("successModalBackdrop").classList.add("hidden");
            switchView("track");
            document.getElementById("trackQueryInput").value = ticket.id;
            renderTrackResult(ticket.id);
        };
    }

    /* ----------------------------------------------------------------------
       Track Complaint View & Stepper
       ---------------------------------------------------------------------- */
    function buildStepperHtml(status) {
        const steps = ["Submitted", "Assigned", "In Progress", "Resolved", "Closed"];
        if (status === "Rejected") {
            return `
                <div class="stepper">
                    <div class="step-node completed"><div class="step-circle">✓</div><div class="step-label">Submitted</div></div>
                    <div class="step-node rejected"><div class="step-circle">✕</div><div class="step-label">Rejected</div></div>
                </div>`;
        }
        const idxMap = { "Pending": 0, "Assigned": 1, "In Progress": 2, "Escalated": 2, "Resolved": 3, "Closed": 4 };
        const currentIdx = idxMap[status] !== undefined ? idxMap[status] : 0;

        return `
            <div class="stepper">
                ${steps
                    .map((label, idx) => {
                        let cls = "";
                        let symbol = idx + 1;
                        if (idx < currentIdx) {
                            cls = "completed";
                            symbol = "✓";
                        } else if (idx === currentIdx) {
                            cls = status === "Escalated" ? "escalated" : "current";
                            symbol = status === "Escalated" ? "!" : idx + 1;
                        }
                        const displayLabel = idx === 2 && status === "Escalated" ? "Escalated" : label;
                        return `<div class="step-node ${cls}"><div class="step-circle">${symbol}</div><div class="step-label">${displayLabel}</div></div>`;
                    })
                    .join("")}
            </div>`;
    }

    function renderTrackChips() {
        const container = document.getElementById("quickTicketChips");
        const samples = state.complaints.slice(0, 5);
        container.innerHTML = `<span class="cell-sub">Sample tickets:</span>` + samples
            .map((c) => `<button type="button" class="chip-btn" data-track-chip="${escapeHtml(c.id)}">${escapeHtml(c.id)}</button>`)
            .join("");
    }

    function renderTrackResult(query) {
        const container = document.getElementById("trackResultContainer");
        const q = String(query || "").trim().toLowerCase();
        if (!q) {
            container.innerHTML = "";
            return;
        }

        const matches = state.complaints.filter(
            (c) => c.id.toLowerCase() === q || c.email.toLowerCase() === q
        );

        if (matches.length === 0) {
            container.innerHTML = `
                <div class="card empty-state">
                    <h3>No Ticket Found for "${escapeHtml(query)}"</h3>
                    <p>Verify the Ticket ID (e.g., <code>OCMS-2026-1001</code>) or email address and try again.</p>
                </div>`;
            return;
        }

        const ticket = matches[0];
        state.activeTrackId = ticket.id;
        const sla = getSlaState(ticket);

        container.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div>
                        <span class="ticket-id-chip">${escapeHtml(ticket.id)}</span>
                        <h3 style="margin-top:8px;">${escapeHtml(ticket.subject)}</h3>
                    </div>
                    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                        <span class="badge ${priorityClass(ticket.priority)}">${escapeHtml(ticket.priority)}</span>
                        <span class="badge ${statusClass(ticket.status)}">${escapeHtml(ticket.status)}</span>
                        <button class="btn btn-secondary btn-sm" id="trackPrintBtn">Print Receipt</button>
                        <button class="btn btn-primary btn-sm" data-open-ticket="${escapeHtml(ticket.id)}">Open Full Controls</button>
                    </div>
                </div>

                ${buildStepperHtml(ticket.status)}

                <div class="detail-meta-grid">
                    <div class="detail-meta-item"><label>Department</label><span>${escapeHtml(ticket.department)}</span></div>
                    <div class="detail-meta-item"><label>Assigned Officer</label><span>${escapeHtml(ticket.assignedOfficer)}</span></div>
                    <div class="detail-meta-item"><label>SLA Status</label><span>${escapeHtml(sla.label)}</span></div>
                    <div class="detail-meta-item"><label>Category</label><span>${escapeHtml(ticket.category)} / ${escapeHtml(ticket.subCategory)}</span></div>
                    <div class="detail-meta-item"><label>Submitted On</label><span>${formatDateTime(ticket.createdAt)}</span></div>
                    <div class="detail-meta-item"><label>Last Updated</label><span>${formatDateTime(ticket.updatedAt)}</span></div>
                </div>

                <h4>Audit Trail & Updates</h4>
                <div class="timeline-list">
                    ${ticket.timeline
                        .map(
                            (t) => `
                        <div class="timeline-entry">
                            <div><strong>${escapeHtml(t.action)}</strong> — ${escapeHtml(t.note)}</div>
                            <div class="timeline-entry-meta">${escapeHtml(t.actor)} • ${formatDateTime(t.at)}</div>
                        </div>`
                        )
                        .join("")}
                </div>

                <form class="comment-box" id="trackFollowupForm">
                    <input type="text" id="trackFollowupInput" placeholder="Post a follow-up note or inquiry on this ticket..." required>
                    <button type="submit" class="btn btn-primary btn-sm">Post Reply</button>
                </form>
            </div>
        `;

        document.getElementById("trackPrintBtn").onclick = () => printTicketReceipt(ticket);
        document.getElementById("trackFollowupForm").onsubmit = (ev) => {
            ev.preventDefault();
            const msg = document.getElementById("trackFollowupInput").value.trim();
            if (!msg) return;
            addTicketTimelineEntry(ticket.id, "Follow-up Comment", msg);
            renderTrackResult(ticket.id);
        };
    }

    /* ----------------------------------------------------------------------
       Directory View (Filter, Sort, Paginate, Export/Import)
       ---------------------------------------------------------------------- */
    function getFilteredComplaints() {
        const search = document.getElementById("filterSearch").value.trim().toLowerCase();
        const cat = document.getElementById("filterCategory").value;
        const st = document.getElementById("filterStatus").value;
        const prio = document.getElementById("filterPriority").value;
        const sort = document.getElementById("filterSort").value;

        const prioWeight = { Critical: 4, High: 3, Medium: 2, Low: 1 };

        const filtered = state.complaints.filter((c) => {
            if (cat !== "all" && c.category !== cat) return false;
            if (st !== "all" && c.status !== st) return false;
            if (prio !== "all" && c.priority !== prio) return false;
            if (search) {
                const hay = `${c.id} ${c.subject} ${c.name} ${c.description} ${c.department} ${c.assignedOfficer}`.toLowerCase();
                if (!hay.includes(search)) return false;
            }
            return true;
        });

        filtered.sort((a, b) => {
            if (sort === "oldest") return new Date(a.createdAt) - new Date(b.createdAt);
            if (sort === "priority") return (prioWeight[b.priority] || 0) - (prioWeight[a.priority] || 0);
            if (sort === "status") return a.status.localeCompare(b.status);
            return new Date(b.createdAt) - new Date(a.createdAt);
        });

        return filtered;
    }

    function renderDirectory() {
        const filtered = getFilteredComplaints();
        const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
        if (state.currentPage > totalPages) state.currentPage = totalPages;

        const start = (state.currentPage - 1) * state.pageSize;
        const slice = filtered.slice(start, start + state.pageSize);

        document.getElementById("directoryCountLabel").textContent =
            `Showing ${filtered.length === 0 ? 0 : start + 1}–${Math.min(start + state.pageSize, filtered.length)} of ${filtered.length} matching records`;

        const tbody = document.getElementById("directoryTableBody");
        if (slice.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8" class="empty-state">No complaints match your current filter criteria.</td></tr>`;
        } else {
            const canDelete = state.session.role === "admin";
            tbody.innerHTML = slice
                .map((c) => {
                    const reporter = c.anonymous && state.session.role === "citizen" ? "Anonymous Reporter" : c.name;
                    return `
                    <tr>
                        <td><span class="ticket-id-chip">${escapeHtml(c.id)}</span></td>
                        <td>
                            <div class="cell-title">${escapeHtml(c.subject)}</div>
                            <div class="cell-sub">${escapeHtml(reporter)} (${escapeHtml(c.reporterType)})</div>
                        </td>
                        <td>
                            <div>${escapeHtml(c.category)}</div>
                            <div class="cell-sub">${escapeHtml(c.department)}</div>
                        </td>
                        <td><span class="badge ${priorityClass(c.priority)}">${escapeHtml(c.priority)}</span></td>
                        <td>${escapeHtml(c.assignedOfficer)}</td>
                        <td><span class="badge ${statusClass(c.status)}">${escapeHtml(c.status)}</span></td>
                        <td class="cell-sub">${formatDateTime(c.updatedAt)}</td>
                        <td>
                            <div style="display:flex;gap:6px;">
                                <button class="btn btn-secondary btn-sm" data-open-ticket="${escapeHtml(c.id)}">View</button>
                                ${canDelete ? `<button class="btn btn-danger-outline btn-sm" data-delete-ticket="${escapeHtml(c.id)}">Delete</button>` : ""}
                            </div>
                        </td>
                    </tr>`;
                })
                .join("");
        }

        // Pagination
        const pagBar = document.getElementById("paginationBar");
        let btns = `<button class="page-btn" data-page="${state.currentPage - 1}" ${state.currentPage === 1 ? "disabled" : ""}>Prev</button>`;
        for (let p = 1; p <= totalPages; p++) {
            btns += `<button class="page-btn ${p === state.currentPage ? "active" : ""}" data-page="${p}">${p}</button>`;
        }
        btns += `<button class="page-btn" data-page="${state.currentPage + 1}" ${state.currentPage === totalPages ? "disabled" : ""}>Next</button>`;
        pagBar.innerHTML = `<span class="cell-sub">Page ${state.currentPage} of ${totalPages}</span><div class="page-buttons">${btns}</div>`;
    }

    function exportCsv() {
        const rows = getFilteredComplaints();
        const headers = ["Ticket ID", "Name", "Email", "Category", "Sub-Category", "Department", "Officer", "Priority", "Status", "Created At", "Updated At", "Subject"];
        const csvEscape = (v) => `"${String(v || "").replace(/"/g, '""')}"`;
        const lines = [headers.join(",")];
        rows.forEach((c) => {
            lines.push([c.id, c.name, c.email, c.category, c.subCategory, c.department, c.assignedOfficer, c.priority, c.status, c.createdAt, c.updatedAt, c.subject].map(csvEscape).join(","));
        });
        downloadFile("resolvehub_complaints.csv", lines.join("\r\n"), "text/csv;charset=utf-8;");
        showToast(`Exported ${rows.length} complaints to CSV.`, "success");
    }

    function exportJson() {
        const payload = JSON.stringify({ exportedAt: new Date().toISOString(), complaints: state.complaints }, null, 2);
        downloadFile("resolvehub_backup.json", payload, "application/json");
        showToast("JSON backup downloaded.", "success");
    }

    function downloadFile(filename, content, mime) {
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function handleImportJson(e) {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(reader.result);
                const list = Array.isArray(parsed) ? parsed : parsed.complaints;
                if (!Array.isArray(list)) throw new Error("Invalid format");
                state.complaints = list;
                StorageManager.saveComplaints(list);
                renderAllViews();
                showToast(`Imported ${list.length} complaint records.`, "success");
            } catch (err) {
                showToast("Invalid JSON backup file.", "error");
            }
            e.target.value = "";
        };
        reader.readAsText(file);
    }

    /* ----------------------------------------------------------------------
       Detail Modal & Workflow Mutations
       ---------------------------------------------------------------------- */
    function addTicketTimelineEntry(ticketId, action, note, updates) {
        const idx = state.complaints.findIndex((c) => c.id === ticketId);
        if (idx === -1) return null;
        const now = new Date().toISOString();
        const ticket = state.complaints[idx];
        Object.assign(ticket, updates || {}, { updatedAt: now });
        ticket.timeline.push({
            at: now,
            actor: state.session ? state.session.name : "System",
            action,
            note
        });
        StorageManager.saveComplaints(state.complaints);
        renderAllViews();
        return ticket;
    }

    function openDetailModal(ticketId) {
        const ticket = state.complaints.find((c) => c.id === ticketId);
        if (!ticket) return;

        document.getElementById("detailTicketId").textContent = ticket.id;
        document.getElementById("detailModalTitle").textContent = ticket.subject;

        const canManage = state.session.role === "admin" || state.session.role === "officer";
        const sla = getSlaState(ticket);
        const reporterDisplay = ticket.anonymous && state.session.role === "citizen" ? "Anonymous Reporter" : `${ticket.name} (${ticket.email})`;

        const deptOptions = DEPARTMENTS.map(
            (d) => `<option value="${escapeHtml(d.name)}" ${d.name === ticket.department ? "selected" : ""}>${escapeHtml(d.name)} (${escapeHtml(d.officer)})</option>`
        ).join("");

        const statusOptions = STATUS_ORDER.map(
            (s) => `<option value="${s}" ${s === ticket.status ? "selected" : ""}>${s}</option>`
        ).join("");

        const prioOptions = ["Low", "Medium", "High", "Critical"]
            .map((p) => `<option value="${p}" ${p === ticket.priority ? "selected" : ""}>${p}</option>`)
            .join("");

        let attachmentHtml = "";
        if (ticket.attachment) {
            attachmentHtml = ticket.attachment.type && ticket.attachment.type.startsWith("image/")
                ? `<div class="attachment-preview"><img src="${ticket.attachment.dataUrl}" alt="Evidence"><div><strong>${escapeHtml(ticket.attachment.name)}</strong></div></div>`
                : `<div class="attachment-preview"><div><strong>Attached Evidence:</strong> ${escapeHtml(ticket.attachment.name)}</div></div>`;
        }

        const adminControlsHtml = canManage
            ? `
            <div class="admin-action-panel">
                <strong>Officer / Admin Workflow Controls</strong>
                <div class="admin-action-grid">
                    <div>
                        <label>Update Status</label>
                        <select id="modalStatusSelect">${statusOptions}</select>
                    </div>
                    <div>
                        <label>Priority</label>
                        <select id="modalPrioritySelect">${prioOptions}</select>
                    </div>
                    <div>
                        <label>Reassign Department</label>
                        <select id="modalDeptSelect">${deptOptions}</select>
                    </div>
                </div>
                <div class="form-group" style="margin-top:10px;margin-bottom:8px;">
                    <label for="modalResolutionNote">Action / Resolution Remark</label>
                    <input type="text" id="modalResolutionNote" placeholder="Describe action taken, root cause, or resolution summary...">
                </div>
                <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
                    <button type="button" class="btn btn-secondary btn-sm" id="modalEscalateBtn">Escalate Ticket</button>
                    <button type="button" class="btn btn-primary btn-sm" id="modalSaveUpdateBtn">Save Workflow Update</button>
                </div>
            </div>`
            : "";

        const canRate = ticket.status === "Resolved" || ticket.status === "Closed";
        const ratingHtml = canRate
            ? `
            <div class="card" style="margin-top:14px;padding:14px;">
                <strong>Citizen Resolution Feedback</strong>
                <div class="rating-stars" id="modalRatingStars">
                    ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-btn ${(ticket.rating || 0) >= n ? "active" : ""}" data-star="${n}">★</button>`).join("")}
                </div>
                <div class="comment-box" style="margin-top:6px;">
                    <input type="text" id="modalFeedbackInput" value="${escapeHtml(ticket.feedback || "")}" placeholder="Share your satisfaction feedback...">
                    <button type="button" class="btn btn-secondary btn-sm" id="saveFeedbackBtn">Save Rating</button>
                </div>
            </div>`
            : "";

        document.getElementById("detailModalBody").innerHTML = `
            ${buildStepperHtml(ticket.status)}
            <div class="detail-meta-grid">
                <div class="detail-meta-item"><label>Complainant</label><span>${escapeHtml(reporterDisplay)}</span></div>
                <div class="detail-meta-item"><label>Category</label><span>${escapeHtml(ticket.category)} • ${escapeHtml(ticket.subCategory)}</span></div>
                <div class="detail-meta-item"><label>Location / Unit</label><span>${escapeHtml(ticket.location)}</span></div>
                <div class="detail-meta-item"><label>Department & Officer</label><span>${escapeHtml(ticket.department)} (${escapeHtml(ticket.assignedOfficer)})</span></div>
                <div class="detail-meta-item"><label>Priority & SLA</label><span><span class="badge ${priorityClass(ticket.priority)}">${escapeHtml(ticket.priority)}</span> • ${escapeHtml(sla.label)}</span></div>
                <div class="detail-meta-item"><label>Status</label><span><span class="badge ${statusClass(ticket.status)}">${escapeHtml(ticket.status)}</span></span></div>
            </div>

            <div class="detail-description-box">${escapeHtml(ticket.description)}</div>
            ${attachmentHtml}
            ${adminControlsHtml}

            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
                <h4 style="margin:0;">Timeline & Communication Log</h4>
                <button type="button" class="btn btn-secondary btn-sm" id="modalPrintReceiptBtn">Print Ticket Slip</button>
            </div>
            <div class="timeline-list">
                ${ticket.timeline
                    .map(
                        (t) => `
                    <div class="timeline-entry">
                        <div><strong>${escapeHtml(t.action)}</strong> — ${escapeHtml(t.note)}</div>
                        <div class="timeline-entry-meta">${escapeHtml(t.actor)} • ${formatDateTime(t.at)}</div>
                    </div>`
                    )
                    .join("")}
            </div>

            <form class="comment-box" id="modalCommentForm">
                <input type="text" id="modalCommentInput" placeholder="Add a public comment or clarification..." required>
                <button type="submit" class="btn btn-primary btn-sm">Add Comment</button>
            </form>

            ${ratingHtml}
        `;

        document.getElementById("detailModalBackdrop").classList.remove("hidden");

        document.getElementById("modalPrintReceiptBtn").onclick = () => printTicketReceipt(ticket);

        document.getElementById("modalCommentForm").onsubmit = (ev) => {
            ev.preventDefault();
            const txt = document.getElementById("modalCommentInput").value.trim();
            if (!txt) return;
            addTicketTimelineEntry(ticket.id, "Comment", txt);
            openDetailModal(ticket.id);
            showToast("Comment posted.", "success");
        };

        if (canManage) {
            document.getElementById("modalSaveUpdateBtn").onclick = () => {
                const newStatus = document.getElementById("modalStatusSelect").value;
                const newPrio = document.getElementById("modalPrioritySelect").value;
                const newDept = document.getElementById("modalDeptSelect").value;
                const deptObj = DEPARTMENTS.find((d) => d.name === newDept);
                const officer = deptObj ? deptObj.officer : ticket.assignedOfficer;
                const note = document.getElementById("modalResolutionNote").value.trim() || `Updated status to ${newStatus} (${newPrio} priority).`;

                addTicketTimelineEntry(ticket.id, newStatus, note, {
                    status: newStatus,
                    priority: newPrio,
                    department: newDept,
                    assignedOfficer: officer
                });
                addNotification(ticket.id, `${ticket.id} updated to ${newStatus} by ${state.session.name}`);
                openDetailModal(ticket.id);
                showToast(`Updated ${ticket.id} to ${newStatus}`, "success");
            };

            document.getElementById("modalEscalateBtn").onclick = () => {
                const note = document.getElementById("modalResolutionNote").value.trim() || "Escalated for urgent supervisory intervention.";
                addTicketTimelineEntry(ticket.id, "Escalated", note, { status: "Escalated", priority: "Critical" });
                addNotification(ticket.id, `Ticket ${ticket.id} ESCALATED`);
                openDetailModal(ticket.id);
                showToast(`${ticket.id} escalated to Critical.`, "warning");
            };
        }

        if (canRate) {
            let selectedStar = ticket.rating || 5;
            document.querySelectorAll("#modalRatingStars .star-btn").forEach((btn) => {
                btn.onclick = () => {
                    selectedStar = parseInt(btn.getAttribute("data-star"), 10);
                    document.querySelectorAll("#modalRatingStars .star-btn").forEach((b) => {
                        b.classList.toggle("active", parseInt(b.getAttribute("data-star"), 10) <= selectedStar);
                    });
                };
            });
            document.getElementById("saveFeedbackBtn").onclick = () => {
                const fb = document.getElementById("modalFeedbackInput").value.trim();
                addTicketTimelineEntry(ticket.id, "Feedback Rated", `Rated ${selectedStar}/5 stars. ${fb}`, {
                    rating: selectedStar,
                    feedback: fb
                });
                openDetailModal(ticket.id);
                showToast("Thank you for your feedback!", "success");
            };
        }
    }

    function printTicketReceipt(ticket) {
        const sheet = document.getElementById("printTicketSheet");
        sheet.innerHTML = `
            <div style="font-family:Segoe UI,Arial,sans-serif;max-width:720px;margin:0 auto;border:2px solid #0f172a;padding:24px;">
                <h1 style="margin:0 0 4px;">ResolveHub — Official Complaint Receipt</h1>
                <p style="margin:0 0 18px;color:#475569;">Generated on ${new Date().toLocaleString()}</p>
                <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
                    <tr><td style="padding:6px;border:1px solid #cbd5e1;"><strong>Ticket ID</strong></td><td style="padding:6px;border:1px solid #cbd5e1;">${escapeHtml(ticket.id)}</td></tr>
                    <tr><td style="padding:6px;border:1px solid #cbd5e1;"><strong>Complainant</strong></td><td style="padding:6px;border:1px solid #cbd5e1;">${escapeHtml(ticket.name)} (${escapeHtml(ticket.email)})</td></tr>
                    <tr><td style="padding:6px;border:1px solid #cbd5e1;"><strong>Category</strong></td><td style="padding:6px;border:1px solid #cbd5e1;">${escapeHtml(ticket.category)} / ${escapeHtml(ticket.subCategory)}</td></tr>
                    <tr><td style="padding:6px;border:1px solid #cbd5e1;"><strong>Department & Officer</strong></td><td style="padding:6px;border:1px solid #cbd5e1;">${escapeHtml(ticket.department)} (${escapeHtml(ticket.assignedOfficer)})</td></tr>
                    <tr><td style="padding:6px;border:1px solid #cbd5e1;"><strong>Priority & Status</strong></td><td style="padding:6px;border:1px solid #cbd5e1;">${escapeHtml(ticket.priority)} — ${escapeHtml(ticket.status)}</td></tr>
                    <tr><td style="padding:6px;border:1px solid #cbd5e1;"><strong>SLA Deadline</strong></td><td style="padding:6px;border:1px solid #cbd5e1;">${formatDateTime(ticket.slaDueAt)}</td></tr>
                </table>
                <h3>Subject: ${escapeHtml(ticket.subject)}</h3>
                <p>${escapeHtml(ticket.description)}</p>
            </div>
        `;
        document.body.classList.add("printing-ticket");
        window.print();
        setTimeout(() => document.body.classList.remove("printing-ticket"), 400);
    }

    /* ----------------------------------------------------------------------
       Analytics, Departments & FAQ Views
       ---------------------------------------------------------------------- */
    function renderAnalytics() {
        const m = computeMetrics();
        const escalationRate = m.total > 0 ? Math.round((m.escalated / m.total) * 100) : 0;

        document.getElementById("analyticsKpiGrid").innerHTML = `
            <div class="kpi-card"><span class="kpi-label">Resolution Rate</span><div class="kpi-value">${m.resolutionRate}%</div><span class="kpi-foot">${m.resolved} of ${m.total} resolved/closed</span></div>
            <div class="kpi-card"><span class="kpi-label">Avg Turnaround</span><div class="kpi-value">${m.avgResHours}h</div><span class="kpi-foot">Mean time to resolve</span></div>
            <div class="kpi-card"><span class="kpi-label">Escalation Rate</span><div class="kpi-value">${escalationRate}%</div><span class="kpi-foot">${m.escalated} escalated tickets</span></div>
            <div class="kpi-card"><span class="kpi-label">Satisfaction Score</span><div class="kpi-value">${m.avgRating} ★</div><span class="kpi-foot">From verified citizen ratings</span></div>
        `;

        const statusCounts = {};
        STATUS_ORDER.forEach((s) => (statusCounts[s] = 0));
        state.complaints.forEach((c) => {
            statusCounts[c.status] = (statusCounts[c.status] || 0) + 1;
        });

        const categoryCounts = {};
        Object.keys(CATEGORY_MAP).forEach((k) => (categoryCounts[k] = 0));
        state.complaints.forEach((c) => {
            categoryCounts[c.category] = (categoryCounts[c.category] || 0) + 1;
        });

        const priorityCounts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
        state.complaints.forEach((c) => {
            priorityCounts[c.priority] = (priorityCounts[c.priority] || 0) + 1;
        });

        Charts.renderStatusDonut(
            document.getElementById("statusChartCanvas"),
            document.getElementById("statusChartLegend"),
            statusCounts
        );
        Charts.renderCategoryBar(document.getElementById("categoryChartCanvas"), categoryCounts);
        Charts.renderPriorityBar(document.getElementById("priorityChartCanvas"), priorityCounts);
        Charts.renderTrendLine(document.getElementById("trendChartCanvas"), state.complaints);

        // Department performance table
        document.getElementById("deptPerformanceBody").innerHTML = DEPARTMENTS.map((d) => {
            const deptTickets = state.complaints.filter((c) => c.department === d.name);
            const resolved = deptTickets.filter((c) => c.status === "Resolved" || c.status === "Closed").length;
            const open = deptTickets.filter((c) => isActiveStatus(c.status)).length;
            const rate = deptTickets.length ? Math.round((resolved / deptTickets.length) * 100) : 100;
            const rated = deptTickets.filter((c) => typeof c.rating === "number" && c.rating > 0);
            const avg = rated.length ? (rated.reduce((s, c) => s + c.rating, 0) / rated.length).toFixed(1) + " ★" : "—";
            return `
                <tr>
                    <td><strong>${escapeHtml(d.name)}</strong></td>
                    <td>${escapeHtml(d.officer)}</td>
                    <td>${deptTickets.length}</td>
                    <td>${open}</td>
                    <td>${resolved}</td>
                    <td><span class="badge ${rate >= 50 ? "badge-resolved" : "badge-pending"}">${rate}%</span></td>
                    <td>${avg}</td>
                </tr>`;
        }).join("");
    }

    function renderDepartments() {
        document.getElementById("departmentsGrid").innerHTML = DEPARTMENTS.map((d) => {
            const count = state.complaints.filter((c) => c.department === d.name).length;
            const active = state.complaints.filter((c) => c.department === d.name && isActiveStatus(c.status)).length;
            return `
            <div class="dept-card">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <span class="ticket-id-chip">${escapeHtml(d.id)}</span>
                    <span class="badge badge-assigned">${active} active / ${count} total</span>
                </div>
                <h3>${escapeHtml(d.name)}</h3>
                <div class="dept-meta"><strong>Nodal Officer:</strong> ${escapeHtml(d.officer)}</div>
                <div class="dept-meta"><strong>Desk Email:</strong> ${escapeHtml(d.email)}</div>
                <div class="dept-meta"><strong>Categories:</strong> ${escapeHtml(d.categories.join(", "))}</div>
                <div class="dept-meta"><strong>Target SLA:</strong> ${escapeHtml(d.targetSla)}</div>
            </div>`;
        }).join("");
    }

    function renderFaqs() {
        const container = document.getElementById("faqList");
        container.innerHTML = FAQS.map(
            (f, idx) => `
            <div class="faq-item ${idx === 0 ? "open" : ""}">
                <button type="button" class="faq-question">
                    <span>${escapeHtml(f.q)}</span>
                    <span>${idx === 0 ? "−" : "+"}</span>
                </button>
                <div class="faq-answer">${escapeHtml(f.a)}</div>
            </div>`
        ).join("");

        container.querySelectorAll(".faq-question").forEach((btn) => {
            btn.onclick = () => {
                const item = btn.parentElement;
                item.classList.toggle("open");
                btn.lastElementChild.textContent = item.classList.contains("open") ? "−" : "+";
            };
        });
    }

    /* ----------------------------------------------------------------------
       Auth Modal Logic
       ---------------------------------------------------------------------- */
    function openAuthModal() {
        const list = document.getElementById("quickAccountList");
        list.innerHTML = state.users
            .map(
                (u) => `
            <button type="button" class="quick-account-btn" data-login-uid="${escapeHtml(u.id)}">
                <div>
                    <div><strong>${escapeHtml(u.name)}</strong></div>
                    <div class="cell-sub">${escapeHtml(u.email)} • ${escapeHtml(u.roleLabel || u.role)}</div>
                </div>
                <span class="badge ${u.role === "admin" ? "badge-critical" : u.role === "officer" ? "badge-assigned" : "badge-resolved"}">${escapeHtml(u.role.toUpperCase())}</span>
            </button>`
            )
            .join("");

        list.querySelectorAll("[data-login-uid]").forEach((btn) => {
            btn.onclick = () => {
                const u = state.users.find((x) => x.id === btn.getAttribute("data-login-uid"));
                if (u) {
                    state.session = u;
                    StorageManager.saveSession(u);
                    renderSessionUI();
                    renderAllViews();
                    document.getElementById("authModalBackdrop").classList.add("hidden");
                    showToast(`Signed in as ${u.name} (${u.role})`, "success");
                }
            };
        });

        document.getElementById("authModalBackdrop").classList.remove("hidden");
    }

    function renderAllViews() {
        renderDashboard();
        renderDirectory();
        renderTrackChips();
        renderDepartments();
        if (state.activeView === "analytics") renderAnalytics();
        if (state.activeTrackId && state.activeView === "track") renderTrackResult(state.activeTrackId);
    }

    /* ----------------------------------------------------------------------
       Event Wiring & Bootstrapping
       ---------------------------------------------------------------------- */
    function bindEvents() {
        // Navigation
        document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
            btn.addEventListener("click", () => switchView(btn.getAttribute("data-view")));
        });
        document.querySelectorAll("[data-nav-target]").forEach((btn) => {
            btn.addEventListener("click", () => switchView(btn.getAttribute("data-nav-target")));
        });
        document.getElementById("headerNewComplaintBtn").addEventListener("click", () => switchView("submit"));

        // Mobile Sidebar
        document.getElementById("hamburgerBtn").addEventListener("click", () => {
            document.getElementById("sidebar").classList.add("open");
            document.getElementById("sidebarBackdrop").classList.remove("hidden");
        });
        const closeDrawer = () => {
            document.getElementById("sidebar").classList.remove("open");
            document.getElementById("sidebarBackdrop").classList.add("hidden");
        };
        document.getElementById("sidebarCloseBtn").addEventListener("click", closeDrawer);
        document.getElementById("sidebarBackdrop").addEventListener("click", closeDrawer);

        // Quick Search
        document.getElementById("quickSearchForm").addEventListener("submit", (e) => {
            e.preventDefault();
            const q = document.getElementById("quickSearchInput").value.trim();
            if (!q) return;
            switchView("track");
            document.getElementById("trackQueryInput").value = q;
            renderTrackResult(q);
        });

        // Quick Role Switcher
        document.querySelectorAll("[data-quick-role]").forEach((btn) => {
            btn.addEventListener("click", () => switchToRole(btn.getAttribute("data-quick-role")));
        });

        // Theme Toggle
        document.getElementById("themeToggleBtn").addEventListener("click", () => {
            const cur = document.documentElement.getAttribute("data-theme") || "light";
            applyTheme(cur === "light" ? "dark" : "light");
        });

        // Notifications Dropdown
        document.getElementById("notifBellBtn").addEventListener("click", (e) => {
            e.stopPropagation();
            document.getElementById("notifDropdown").classList.toggle("hidden");
        });
        document.getElementById("markAllReadBtn").addEventListener("click", () => {
            state.notifications.forEach((n) => (n.unread = false));
            StorageManager.saveNotifications(state.notifications);
            renderNotifications();
        });
        document.getElementById("notifList").addEventListener("click", (e) => {
            const item = e.target.closest("[data-notif-ticket]");
            if (!item) return;
            const nid = item.getAttribute("data-notif-id");
            const nObj = state.notifications.find((n) => n.id === nid);
            if (nObj) nObj.unread = false;
            StorageManager.saveNotifications(state.notifications);
            renderNotifications();
            document.getElementById("notifDropdown").classList.add("hidden");
            openDetailModal(item.getAttribute("data-notif-ticket"));
        });
        document.addEventListener("click", (e) => {
            if (!e.target.closest(".notification-wrapper")) {
                document.getElementById("notifDropdown").classList.add("hidden");
            }
        });

        // Submit Form
        document.getElementById("complaintForm").addEventListener("submit", handleComplaintSubmit);
        document.getElementById("resetComplaintFormBtn").addEventListener("click", resetComplaintForm);
        document.getElementById("cmpAttachment").addEventListener("change", handleAttachmentInput);

        // Track Form & Chips
        document.getElementById("trackSearchForm").addEventListener("submit", (e) => {
            e.preventDefault();
            renderTrackResult(document.getElementById("trackQueryInput").value);
        });
        document.getElementById("quickTicketChips").addEventListener("click", (e) => {
            const btn = e.target.closest("[data-track-chip]");
            if (!btn) return;
            const id = btn.getAttribute("data-track-chip");
            document.getElementById("trackQueryInput").value = id;
            renderTrackResult(id);
        });

        // Directory Filters & Pagination
        ["filterSearch", "filterCategory", "filterStatus", "filterPriority", "filterSort"].forEach((id) => {
            document.getElementById(id).addEventListener("input", () => {
                state.currentPage = 1;
                renderDirectory();
            });
            document.getElementById(id).addEventListener("change", () => {
                state.currentPage = 1;
                renderDirectory();
            });
        });
        document.getElementById("clearFiltersBtn").addEventListener("click", () => {
            document.getElementById("filterSearch").value = "";
            document.getElementById("filterCategory").value = "all";
            document.getElementById("filterStatus").value = "all";
            document.getElementById("filterPriority").value = "all";
            document.getElementById("filterSort").value = "newest";
            state.currentPage = 1;
            renderDirectory();
        });
        document.getElementById("paginationBar").addEventListener("click", (e) => {
            const btn = e.target.closest("[data-page]");
            if (!btn || btn.disabled) return;
            state.currentPage = parseInt(btn.getAttribute("data-page"), 10);
            renderDirectory();
        });

        // Export / Import / Reset Demo
        document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
        document.getElementById("exportJsonBtn").addEventListener("click", exportJson);
        document.getElementById("importJsonInput").addEventListener("change", handleImportJson);
        document.getElementById("resetDemoDataBtn").addEventListener("click", () => {
            openConfirmModal("Reset Demo Data?", "This will restore the default 12 sample complaints and clear custom changes.", () => {
                state.complaints = StorageManager.resetDemoData();
                state.notifications = StorageManager.getNotifications();
                renderNotifications();
                renderAllViews();
                showToast("Demo dataset restored.", "info");
            });
        });

        // Global Delegated Ticket Open / Delete
        document.addEventListener("click", (e) => {
            const openBtn = e.target.closest("[data-open-ticket]");
            if (openBtn) {
                openDetailModal(openBtn.getAttribute("data-open-ticket"));
                return;
            }
            const delBtn = e.target.closest("[data-delete-ticket]");
            if (delBtn) {
                const tid = delBtn.getAttribute("data-delete-ticket");
                openConfirmModal("Delete Complaint?", `Are you sure you want to permanently delete ticket ${tid}?`, () => {
                    state.complaints = state.complaints.filter((c) => c.id !== tid);
                    StorageManager.saveComplaints(state.complaints);
                    renderAllViews();
                    showToast(`Ticket ${tid} deleted.`, "info");
                });
            }
        });

        // Print Analytics
        document.getElementById("printAnalyticsBtn").addEventListener("click", () => window.print());

        // Modals Close
        document.getElementById("closeDetailModalBtn").addEventListener("click", () => document.getElementById("detailModalBackdrop").classList.add("hidden"));
        document.getElementById("closeSuccessModalBtn").addEventListener("click", () => document.getElementById("successModalBackdrop").classList.add("hidden"));
        document.getElementById("closeAuthModalBtn").addEventListener("click", () => document.getElementById("authModalBackdrop").classList.add("hidden"));
        document.getElementById("closeConfirmModalBtn").addEventListener("click", closeConfirmModal);
        document.getElementById("confirmCancelBtn").addEventListener("click", closeConfirmModal);
        document.getElementById("confirmProceedBtn").addEventListener("click", () => {
            if (typeof state.confirmCallback === "function") state.confirmCallback();
            closeConfirmModal();
        });

        // Auth Modal Open & Tabs
        document.getElementById("openAuthModalBtn").addEventListener("click", openAuthModal);
        document.getElementById("openAuthFromBannerBtn").addEventListener("click", openAuthModal);
        document.querySelectorAll(".auth-tab").forEach((tab) => {
            tab.addEventListener("click", () => {
                const target = tab.getAttribute("data-auth-tab");
                document.querySelectorAll(".auth-tab").forEach((t) => t.classList.toggle("active", t === tab));
                document.getElementById("authPanelQuick").classList.toggle("active", target === "quick");
                document.getElementById("loginForm").classList.toggle("active", target === "login");
                document.getElementById("registerForm").classList.toggle("active", target === "register");
            });
        });

        document.getElementById("loginForm").addEventListener("submit", (e) => {
            e.preventDefault();
            const email = document.getElementById("loginEmail").value.trim().toLowerCase();
            const pwd = document.getElementById("loginPassword").value;
            const user = state.users.find((u) => u.email.toLowerCase() === email && u.password === pwd);
            if (!user) {
                document.getElementById("loginError").textContent = "Invalid email or password.";
                return;
            }
            document.getElementById("loginError").textContent = "";
            state.session = user;
            StorageManager.saveSession(user);
            renderSessionUI();
            renderAllViews();
            document.getElementById("authModalBackdrop").classList.add("hidden");
            showToast(`Welcome back, ${user.name}!`, "success");
        });

        document.getElementById("registerForm").addEventListener("submit", (e) => {
            e.preventDefault();
            const name = document.getElementById("regName").value.trim();
            const email = document.getElementById("regEmail").value.trim().toLowerCase();
            const password = document.getElementById("regPassword").value;
            if (state.users.some((u) => u.email.toLowerCase() === email)) {
                document.getElementById("registerError").textContent = "An account with this email already exists.";
                return;
            }
            const newUser = {
                id: "U-" + Date.now(),
                name,
                email,
                password,
                role: "citizen",
                roleLabel: "Citizen / Complainant"
            };
            state.users.push(newUser);
            StorageManager.saveUsers(state.users);
            state.session = newUser;
            StorageManager.saveSession(newUser);
            renderSessionUI();
            renderAllViews();
            document.getElementById("authModalBackdrop").classList.add("hidden");
            showToast(`Account created for ${name}!`, "success");
        });
    }

    function bootstrap() {
        StorageManager.init();
        state.complaints = StorageManager.getComplaints();
        state.users = StorageManager.getUsers();
        state.session = StorageManager.getSession();
        state.notifications = StorageManager.getNotifications();

        applyTheme(StorageManager.getTheme());
        initCategoryDropdowns();
        renderSessionUI();
        renderNotifications();
        renderFaqs();
        bindEvents();
        renderAllViews();

        const initialHash = window.location.hash.replace(/^#/, "");
        if (initialHash && VIEW_META[initialHash]) {
            switchView(initialHash);
        }
        window.addEventListener("hashchange", () => {
            const h = window.location.hash.replace(/^#/, "");
            if (h && VIEW_META[h] && h !== state.activeView) switchView(h);
        });
    }

    document.addEventListener("DOMContentLoaded", bootstrap);
})();
