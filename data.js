/* ==========================================================================
   ResolveHub OCMS — Data Store, Domain Constants & LocalStorage Manager
   ========================================================================== */

(function (global) {
    "use strict";

    const STORAGE_KEYS = {
        COMPLAINTS: "resolvehub_ocms_complaints_v1",
        USERS: "resolvehub_ocms_users_v1",
        SESSION: "resolvehub_ocms_session_v1",
        NOTIFICATIONS: "resolvehub_ocms_notifications_v1",
        THEME: "resolvehub_ocms_theme_v1"
    };

    const SLA_HOURS = {
        Critical: 4,
        High: 24,
        Medium: 48,
        Low: 72
    };

    const STATUS_ORDER = [
        "Pending",
        "Assigned",
        "In Progress",
        "Escalated",
        "Resolved",
        "Closed",
        "Rejected"
    ];

    const CATEGORY_MAP = {
        "Technical & IT": {
            department: "IT & Digital Systems",
            officer: "Rohan Verma",
            subCategories: ["Portal Login / Auth", "Server Downtime", "Network / Wi-Fi", "Software Bug", "Data Sync Error"]
        },
        "Service Quality": {
            department: "Customer Experience",
            officer: "Ananya Iyer",
            subCategories: ["Delayed Response", "Staff Conduct", "Incomplete Service", "SLA Breach", "Communication Gap"]
        },
        "Billing & Finance": {
            department: "Finance & Accounts",
            officer: "Vikram Malhotra",
            subCategories: ["Duplicate Charge", "Refund Delay", "Invoice Discrepancy", "Payment Gateway Error", "Fee Waiver"]
        },
        "Infrastructure & Facilities": {
            department: "Facilities & Maintenance",
            officer: "Suresh Kulkarni",
            subCategories: ["Water / Plumbing", "Power / Electrical", "HVAC / Cooling", "Sanitation", "Structural Repair"]
        },
        "Security & Safety": {
            department: "Safety & Compliance",
            officer: "Meera Nair",
            subCategories: ["Unauthorized Access", "CCTV / Surveillance", "Fire Hazard", "Data Privacy", "Emergency Exit"]
        },
        "Academic & Admin": {
            department: "Administration Office",
            officer: "Dr. Kavita Rao",
            subCategories: ["Document Verification", "ID Card / Records", "Exam / Scheduling", "Certificate Delay", "Policy Query"]
        },
        "Harassment & Conduct": {
            department: "Ethics & Vigilance Cell",
            officer: "Justice R. Deshmukh",
            subCategories: ["Workplace Harassment", "Discrimination", "Abuse of Authority", "Whistleblower Report"]
        },
        "Other": {
            department: "General Grievance Desk",
            officer: "Priya Menon",
            subCategories: ["General Feedback", "Suggestion", "Miscellaneous Issue"]
        }
    };

    const DEPARTMENTS = [
        { id: "DEPT-IT", name: "IT & Digital Systems", officer: "Rohan Verma", email: "it.desk@resolvehub.local", categories: ["Technical & IT"], targetSla: "4–24 hrs" },
        { id: "DEPT-CX", name: "Customer Experience", officer: "Ananya Iyer", email: "cx.desk@resolvehub.local", categories: ["Service Quality"], targetSla: "24–48 hrs" },
        { id: "DEPT-FIN", name: "Finance & Accounts", officer: "Vikram Malhotra", email: "finance@resolvehub.local", categories: ["Billing & Finance"], targetSla: "24–48 hrs" },
        { id: "DEPT-FAC", name: "Facilities & Maintenance", officer: "Suresh Kulkarni", email: "facilities@resolvehub.local", categories: ["Infrastructure & Facilities"], targetSla: "4–48 hrs" },
        { id: "DEPT-SEC", name: "Safety & Compliance", officer: "Meera Nair", email: "safety@resolvehub.local", categories: ["Security & Safety"], targetSla: "4–12 hrs" },
        { id: "DEPT-ADM", name: "Administration Office", officer: "Dr. Kavita Rao", email: "admin.office@resolvehub.local", categories: ["Academic & Admin"], targetSla: "48–72 hrs" },
        { id: "DEPT-ETH", name: "Ethics & Vigilance Cell", officer: "Justice R. Deshmukh", email: "vigilance@resolvehub.local", categories: ["Harassment & Conduct"], targetSla: "4–24 hrs" },
        { id: "DEPT-GEN", name: "General Grievance Desk", officer: "Priya Menon", email: "grievance@resolvehub.local", categories: ["Other"], targetSla: "48–72 hrs" }
    ];

    const FAQS = [
        {
            q: "How do I submit a complaint and get a tracking number?",
            a: "Navigate to 'Submit Complaint' in the sidebar, fill out your contact details, choose the Category, Sub-Category, and Priority, describe the issue, and submit. A unique tracking ID (e.g., OCMS-2026-1015) is immediately generated and saved."
        },
        {
            q: "How does automatic department routing work?",
            a: "Each complaint category is mapped to a dedicated nodal department and officer (for example, 'Billing & Finance' routes automatically to Finance & Accounts). Administrators can also reassign tickets manually from the Complaint Detail modal."
        },
        {
            q: "What are the SLA (Service Level Agreement) response deadlines?",
            a: "Critical tickets carry a 4-hour SLA, High priority carries 24 hours, Medium carries 48 hours, and Low carries 72 hours. Any active ticket nearing or exceeding its SLA is highlighted in the Dashboard SLA Alerts feed."
        },
        {
            q: "Does this website require Node.js or a backend server?",
            a: "No. ResolveHub OCMS is built with 100% pure HTML5, CSS3, and Vanilla JavaScript. All records, user accounts, comments, and analytics persist locally in your browser's localStorage and can be exported/imported anytime as CSV or JSON."
        },
        {
            q: "How can I test Citizen, Officer, and Admin permissions?",
            a: "Use the quick role pills in the top header ('Citizen', 'Officer', 'Admin') or click the Account button in the sidebar to sign in or register a new Citizen account."
        },
        {
            q: "How can I back up or transfer my complaint records?",
            a: "Open the 'Complaints Directory' view and click 'Export CSV' for spreadsheet analysis or 'Backup JSON' for a full lossless snapshot that you can restore anytime via 'Import JSON'."
        }
    ];

    const SEED_USERS = [
        { id: "U-ADMIN", name: "Admin User", email: "admin@resolvehub.local", password: "admin123", role: "admin", roleLabel: "Administrator" },
        { id: "U-OFFICER", name: "Rohan Verma", email: "officer@resolvehub.local", password: "officer123", role: "officer", roleLabel: "Support Officer (IT)" },
        { id: "U-CITIZEN", name: "Aarav Sharma", email: "citizen@resolvehub.local", password: "citizen123", role: "citizen", roleLabel: "Citizen / Complainant" }
    ];

    function daysAgoIso(days, hoursOffset) {
        const d = new Date();
        d.setDate(d.getDate() - days);
        d.setHours(d.getHours() - (hoursOffset || 0));
        return d.toISOString();
    }

    function hoursFromIso(iso, hrs) {
        const d = new Date(iso);
        d.setHours(d.getHours() + hrs);
        return d.toISOString();
    }

    function buildSeedComplaints() {
        const items = [
            {
                id: "OCMS-2026-1001",
                name: "Aarav Sharma",
                email: "citizen@resolvehub.local",
                phone: "+91 98765 43210",
                reporterType: "Citizen",
                anonymous: false,
                category: "Technical & IT",
                subCategory: "Portal Login / Auth",
                department: "IT & Digital Systems",
                assignedOfficer: "Rohan Verma",
                priority: "Critical",
                status: "In Progress",
                incidentDate: daysAgoIso(1).slice(0, 10),
                location: "Online Citizen Portal",
                subject: "Two-factor OTP verification timing out during peak hours",
                description: "Users attempting to sign in between 10:00 AM and 12:00 PM receive expired OTP tokens after 35 seconds, blocking grievance submissions.",
                createdAt: daysAgoIso(1, 3),
                updatedAt: daysAgoIso(0, 2),
                attachment: null,
                rating: null,
                feedback: "",
                timeline: [
                    { at: daysAgoIso(1, 3), actor: "Aarav Sharma", action: "Submitted", note: "Complaint lodged and routed to IT & Digital Systems." },
                    { at: daysAgoIso(1, 2), actor: "System Auto-Router", action: "Assigned", note: "Assigned to Rohan Verma (SLA: 4 hours)." },
                    { at: daysAgoIso(0, 2), actor: "Rohan Verma", action: "In Progress", note: "Investigating SMS gateway latency logs and extending OTP TTL to 180s." }
                ]
            },
            {
                id: "OCMS-2026-1002",
                name: "Neha Gupta",
                email: "neha.gupta@example.com",
                phone: "+91 98112 44019",
                reporterType: "Customer",
                anonymous: false,
                category: "Billing & Finance",
                subCategory: "Duplicate Charge",
                department: "Finance & Accounts",
                assignedOfficer: "Vikram Malhotra",
                priority: "High",
                status: "Resolved",
                incidentDate: daysAgoIso(5).slice(0, 10),
                location: "Online Payment Desk",
                subject: "Duplicate utility fee deducted for application #44912",
                description: "UPI payment failed on the first attempt with error code E-504, yet Rs. 1,250 was debited twice from my bank account.",
                createdAt: daysAgoIso(5, 4),
                updatedAt: daysAgoIso(3, 1),
                attachment: null,
                rating: 5,
                feedback: "Refund was processed within 36 hours. Very helpful finance desk.",
                timeline: [
                    { at: daysAgoIso(5, 4), actor: "Neha Gupta", action: "Submitted", note: "Complaint logged with transaction reference." },
                    { at: daysAgoIso(4, 6), actor: "Vikram Malhotra", action: "In Progress", note: "Reconciled settlement batch with payment gateway." },
                    { at: daysAgoIso(3, 1), actor: "Vikram Malhotra", action: "Resolved", note: "Duplicate amount Rs. 1,250 refunded via NEFT ref #REF88421." }
                ]
            },
            {
                id: "OCMS-2026-1003",
                name: "Karthik Nair",
                email: "karthik.n@example.com",
                phone: "+91 97400 11223",
                reporterType: "Student",
                anonymous: false,
                category: "Infrastructure & Facilities",
                subCategory: "Water / Plumbing",
                department: "Facilities & Maintenance",
                assignedOfficer: "Suresh Kulkarni",
                priority: "High",
                status: "Escalated",
                incidentDate: daysAgoIso(2).slice(0, 10),
                location: "Hostel Block C, 3rd Floor",
                subject: "Major pipeline leakage near East Stairwell causing waterlogging",
                description: "Continuous water leakage from the overhead supply valve has flooded the 3rd floor corridor and is seeping toward electrical conduits.",
                createdAt: daysAgoIso(2, 5),
                updatedAt: daysAgoIso(0, 4),
                attachment: null,
                rating: null,
                feedback: "",
                timeline: [
                    { at: daysAgoIso(2, 5), actor: "Karthik Nair", action: "Submitted", note: "Marked High priority due to electrical proximity." },
                    { at: daysAgoIso(1, 7), actor: "Suresh Kulkarni", action: "Assigned", note: "Plumbing crew dispatched for inspection." },
                    { at: daysAgoIso(0, 4), actor: "Admin User", action: "Escalated", note: "Escalated for immediate valve replacement and electrical safety check." }
                ]
            },
            {
                id: "OCMS-2026-1004",
                name: "Pooja Deshpande",
                email: "pooja.d@example.com",
                phone: "+91 98230 99812",
                reporterType: "Citizen",
                anonymous: false,
                category: "Academic & Admin",
                subCategory: "Certificate Delay",
                department: "Administration Office",
                assignedOfficer: "Dr. Kavita Rao",
                priority: "Medium",
                status: "Closed",
                incidentDate: daysAgoIso(6).slice(0, 10),
                location: "Central Records Counter",
                subject: "Bonafide verification certificate pending beyond 10 working days",
                description: "Submitted verification request #DOC-910 on the 14th, status remained unverified despite uploading attested copies.",
                createdAt: daysAgoIso(6, 2),
                updatedAt: daysAgoIso(4, 2),
                attachment: null,
                rating: 4,
                feedback: "Received digital signed copy smoothly once picked up.",
                timeline: [
                    { at: daysAgoIso(6, 2), actor: "Pooja Deshpande", action: "Submitted", note: "Request logged." },
                    { at: daysAgoIso(5, 3), actor: "Dr. Kavita Rao", action: "Resolved", note: "Certificate digitally signed and dispatched via email." },
                    { at: daysAgoIso(4, 2), actor: "Pooja Deshpande", action: "Closed", note: "Confirmed receipt and closed ticket." }
                ]
            },
            {
                id: "OCMS-2026-1005",
                name: "Anonymous Reporter",
                email: "whistle@example.com",
                phone: "+91 90000 00001",
                reporterType: "Employee",
                anonymous: true,
                category: "Security & Safety",
                subCategory: "Fire Hazard",
                department: "Safety & Compliance",
                assignedOfficer: "Meera Nair",
                priority: "Critical",
                status: "Assigned",
                incidentDate: daysAgoIso(0).slice(0, 10),
                location: "Basement Parking Zone B",
                subject: "Blocked emergency fire exit door with storage cartons",
                description: "Multiple wooden crates and packaging boxes are stacked directly against the South Basement fire exit, preventing door clearance.",
                createdAt: daysAgoIso(0, 6),
                updatedAt: daysAgoIso(0, 3),
                attachment: null,
                rating: null,
                feedback: "",
                timeline: [
                    { at: daysAgoIso(0, 6), actor: "Anonymous", action: "Submitted", note: "Urgent safety hazard reported." },
                    { at: daysAgoIso(0, 3), actor: "System Auto-Router", action: "Assigned", note: "Assigned to Meera Nair (Safety & Compliance)." }
                ]
            },
            {
                id: "OCMS-2026-1006",
                name: "Siddharth Joshi",
                email: "sid.joshi@example.com",
                phone: "+91 98901 22344",
                reporterType: "Customer",
                anonymous: false,
                category: "Service Quality",
                subCategory: "Delayed Response",
                department: "Customer Experience",
                assignedOfficer: "Ananya Iyer",
                priority: "Medium",
                status: "Pending",
                incidentDate: daysAgoIso(0).slice(0, 10),
                location: "Helpdesk Counter 4",
                subject: "Long queue wait times and unstaffed grievance counter at noon",
                description: "Visited Counter 4 at 12:15 PM; token system skipped three numbers and no alternate officer was available for 45 minutes.",
                createdAt: daysAgoIso(0, 5),
                updatedAt: daysAgoIso(0, 5),
                attachment: null,
                rating: null,
                feedback: "",
                timeline: [
                    { at: daysAgoIso(0, 5), actor: "Siddharth Joshi", action: "Submitted", note: "Awaiting department review." }
                ]
            },
            {
                id: "OCMS-2026-1007",
                name: "Aarav Sharma",
                email: "citizen@resolvehub.local",
                phone: "+91 98765 43210",
                reporterType: "Citizen",
                anonymous: false,
                category: "Technical & IT",
                subCategory: "Network / Wi-Fi",
                department: "IT & Digital Systems",
                assignedOfficer: "Rohan Verma",
                priority: "Low",
                status: "Resolved",
                incidentDate: daysAgoIso(4).slice(0, 10),
                location: "Public Reading Hall",
                subject: "Intermittent Wi-Fi packet loss in Reading Hall East wing",
                description: "Access point AP-04 drops connections every 15 minutes when more than 20 users connect simultaneously.",
                createdAt: daysAgoIso(4, 3),
                updatedAt: daysAgoIso(2, 4),
                attachment: null,
                rating: 5,
                feedback: "AP firmware update resolved the disconnects completely.",
                timeline: [
                    { at: daysAgoIso(4, 3), actor: "Aarav Sharma", action: "Submitted", note: "Network issue logged." },
                    { at: daysAgoIso(3, 5), actor: "Rohan Verma", action: "In Progress", note: "Replaced PoE switch port and updated AP firmware." },
                    { at: daysAgoIso(2, 4), actor: "Rohan Verma", action: "Resolved", note: "Verified stable throughput for 24 hours." }
                ]
            },
            {
                id: "OCMS-2026-1008",
                name: "Deepak Tiwari",
                email: "deepak.t@example.com",
                phone: "+91 99100 55432",
                reporterType: "Citizen",
                anonymous: false,
                category: "Billing & Finance",
                subCategory: "Invoice Discrepancy",
                department: "Finance & Accounts",
                assignedOfficer: "Vikram Malhotra",
                priority: "Medium",
                status: "In Progress",
                incidentDate: daysAgoIso(2).slice(0, 10),
                location: "Regional Billing Portal",
                subject: "GSTIN number missing on downloadable PDF tax receipt",
                description: "Downloaded receipt #INV-2026-771 omits the registered organization GSTIN despite updating profile settings last month.",
                createdAt: daysAgoIso(2, 2),
                updatedAt: daysAgoIso(1, 1),
                attachment: null,
                rating: null,
                feedback: "",
                timeline: [
                    { at: daysAgoIso(2, 2), actor: "Deepak Tiwari", action: "Submitted", note: "Complaint filed." },
                    { at: daysAgoIso(1, 1), actor: "Vikram Malhotra", action: "In Progress", note: "Regenerating invoice template with synced tax profile." }
                ]
            },
            {
                id: "OCMS-2026-1009",
                name: "Meenakshi Sundaram",
                email: "meenakshi.s@example.com",
                phone: "+91 94440 77812",
                reporterType: "Student",
                anonymous: false,
                category: "Infrastructure & Facilities",
                subCategory: "HVAC / Cooling",
                department: "Facilities & Maintenance",
                assignedOfficer: "Suresh Kulkarni",
                priority: "Low",
                status: "Closed",
                incidentDate: daysAgoIso(6).slice(0, 10),
                location: "Seminar Hall 2",
                subject: "Central air conditioning vent noisy during lectures",
                description: "Rattling vibration from ceiling diffuser #3 makes audio unclear during morning sessions.",
                createdAt: daysAgoIso(6, 5),
                updatedAt: daysAgoIso(5, 1),
                attachment: null,
                rating: 4,
                feedback: "Technician tightened the damper mounts promptly.",
                timeline: [
                    { at: daysAgoIso(6, 5), actor: "Meenakshi Sundaram", action: "Submitted", note: "Logged." },
                    { at: daysAgoIso(5, 4), actor: "Suresh Kulkarni", action: "Resolved", note: "Secured loose diffuser baffle." },
                    { at: daysAgoIso(5, 1), actor: "Admin User", action: "Closed", note: "Verified and closed." }
                ]
            },
            {
                id: "OCMS-2026-1010",
                name: "Farhan Khan",
                email: "farhan.k@example.com",
                phone: "+91 98330 61290",
                reporterType: "Citizen",
                anonymous: false,
                category: "Other",
                subCategory: "Miscellaneous Issue",
                department: "General Grievance Desk",
                assignedOfficer: "Priya Menon",
                priority: "Low",
                status: "Rejected",
                incidentDate: daysAgoIso(3).slice(0, 10),
                location: "External Vendor Portal",
                subject: "Request for third-party commercial advertising banner placement",
                description: "Would like to promote a private coaching center on the grievance portal homepage.",
                createdAt: daysAgoIso(3, 6),
                updatedAt: daysAgoIso(2, 5),
                attachment: null,
                rating: null,
                feedback: "",
                timeline: [
                    { at: daysAgoIso(3, 6), actor: "Farhan Khan", action: "Submitted", note: "Submission received." },
                    { at: daysAgoIso(2, 5), actor: "Priya Menon", action: "Rejected", note: "Out of scope: Portal does not accept commercial advertisements." }
                ]
            },
            {
                id: "OCMS-2026-1011",
                name: "Ritu Chauhan",
                email: "ritu.c@example.com",
                phone: "+91 97111 89012",
                reporterType: "Employee",
                anonymous: false,
                category: "Security & Safety",
                subCategory: "CCTV / Surveillance",
                department: "Safety & Compliance",
                assignedOfficer: "Meera Nair",
                priority: "High",
                status: "Resolved",
                incidentDate: daysAgoIso(3).slice(0, 10),
                location: "Gate 2 Perimeter",
                subject: "Perimeter camera #CAM-09 offline since last thunderstorm",
                description: "Night feed for Gate 2 bicycle parking shows 'No Signal' on security console.",
                createdAt: daysAgoIso(3, 4),
                updatedAt: daysAgoIso(1, 6),
                attachment: null,
                rating: 5,
                feedback: "Camera surge protector replaced and feed restored.",
                timeline: [
                    { at: daysAgoIso(3, 4), actor: "Ritu Chauhan", action: "Submitted", note: "Logged." },
                    { at: daysAgoIso(2, 2), actor: "Meera Nair", action: "In Progress", note: "Technician replacing damaged PoE injector." },
                    { at: daysAgoIso(1, 6), actor: "Meera Nair", action: "Resolved", note: "Feed restored and verified in NVR." }
                ]
            },
            {
                id: "OCMS-2026-1012",
                name: "Harshvardhan Patel",
                email: "harsh.p@example.com",
                phone: "+91 98250 33118",
                reporterType: "Citizen",
                anonymous: false,
                category: "Service Quality",
                subCategory: "Communication Gap",
                department: "Customer Experience",
                assignedOfficer: "Ananya Iyer",
                priority: "Medium",
                status: "Assigned",
                incidentDate: daysAgoIso(1).slice(0, 10),
                location: "West Zone Office",
                subject: "Contradictory document checklist on notice board vs website",
                description: "The physical notice board lists 4 required forms while the online portal asks for 6 forms, causing repeated visits.",
                createdAt: daysAgoIso(1, 7),
                updatedAt: daysAgoIso(1, 2),
                attachment: null,
                rating: null,
                feedback: "",
                timeline: [
                    { at: daysAgoIso(1, 7), actor: "Harshvardhan Patel", action: "Submitted", note: "Submitted." },
                    { at: daysAgoIso(1, 2), actor: "Ananya Iyer", action: "Assigned", note: "Coordinating with Admin Office to unify checklists." }
                ]
            }
        ];

        return items.map((c) => {
            const slaHrs = SLA_HOURS[c.priority] || 48;
            return Object.assign({}, c, {
                slaHours: slaHrs,
                slaDueAt: hoursFromIso(c.createdAt, slaHrs)
            });
        });
    }

    function buildSeedNotifications() {
        return [
            { id: "N-1", ticketId: "OCMS-2026-1005", title: "Critical Safety Ticket Assigned: OCMS-2026-1005 (Fire Hazard)", time: daysAgoIso(0, 3), unread: true },
            { id: "N-2", ticketId: "OCMS-2026-1003", title: "Ticket OCMS-2026-1003 Escalated by Admin User", time: daysAgoIso(0, 4), unread: true },
            { id: "N-3", ticketId: "OCMS-2026-1001", title: "Rohan Verma updated OCMS-2026-1001 to In Progress", time: daysAgoIso(0, 2), unread: true },
            { id: "N-4", ticketId: "OCMS-2026-1002", title: "Neha Gupta rated OCMS-2026-1002 5/5 stars", time: daysAgoIso(3, 1), unread: false }
        ];
    }

    const StorageManager = {
        init() {
            if (!localStorage.getItem(STORAGE_KEYS.COMPLAINTS)) {
                this.saveComplaints(buildSeedComplaints());
            }
            if (!localStorage.getItem(STORAGE_KEYS.USERS)) {
                this.saveUsers(SEED_USERS);
            }
            if (!localStorage.getItem(STORAGE_KEYS.SESSION)) {
                this.saveSession(SEED_USERS[0]);
            }
            if (!localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS)) {
                this.saveNotifications(buildSeedNotifications());
            }
        },
        getComplaints() {
            try {
                const raw = localStorage.getItem(STORAGE_KEYS.COMPLAINTS);
                return raw ? JSON.parse(raw) : [];
            } catch (e) {
                return [];
            }
        },
        saveComplaints(list) {
            localStorage.setItem(STORAGE_KEYS.COMPLAINTS, JSON.stringify(list));
        },
        getUsers() {
            try {
                const raw = localStorage.getItem(STORAGE_KEYS.USERS);
                return raw ? JSON.parse(raw) : SEED_USERS;
            } catch (e) {
                return SEED_USERS;
            }
        },
        saveUsers(users) {
            localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
        },
        getSession() {
            try {
                const raw = localStorage.getItem(STORAGE_KEYS.SESSION);
                return raw ? JSON.parse(raw) : SEED_USERS[0];
            } catch (e) {
                return SEED_USERS[0];
            }
        },
        saveSession(user) {
            localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(user));
        },
        getNotifications() {
            try {
                const raw = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS);
                return raw ? JSON.parse(raw) : [];
            } catch (e) {
                return [];
            }
        },
        saveNotifications(list) {
            localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(list.slice(0, 30)));
        },
        getTheme() {
            return localStorage.getItem(STORAGE_KEYS.THEME) || "light";
        },
        saveTheme(theme) {
            localStorage.setItem(STORAGE_KEYS.THEME, theme);
        },
        resetDemoData() {
            const seeded = buildSeedComplaints();
            this.saveComplaints(seeded);
            this.saveNotifications(buildSeedNotifications());
            return seeded;
        }
    };

    global.OCMS_DATA = {
        SLA_HOURS,
        STATUS_ORDER,
        CATEGORY_MAP,
        DEPARTMENTS,
        FAQS,
        SEED_USERS,
        StorageManager
    };
})(window);
