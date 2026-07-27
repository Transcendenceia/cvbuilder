// Default Resume Data
const DEFAULT_CV_DATA = {
    personal: {
        name: "Nombre Apellido",
        role: "Titulo profesional o especialidad",
        email: "correo@ejemplo.com",
        phone: "",
        address: "Ciudad, Pais",
        website: "portfolio.ejemplo.com",
        instagram: "",
        portfolioUrl: "",
        avatar: "" // Base64 or local image URL
    },
    profile: "Profesional orientado a resultados, con experiencia en proyectos reales, resolucion de problemas y mejora continua. Resume aqui tu propuesta de valor, areas fuertes y el tipo de impacto que puedes aportar en una organizacion.",
    experience: [
        {
            id: "exp-1",
            jobTitle: "Cargo o rol principal",
            company: "Empresa o proyecto",
            location: "Ciudad, Pais",
            dates: "Mes ano - Presente",
            description: "Describe responsabilidades, logros medibles, tecnologias usadas y resultados concretos. Manten frases claras y orientadas a impacto."
        }
    ],
    education: [
        {
            id: "edu-1",
            degree: "Titulacion, curso o certificacion",
            institution: "Institucion",
            location: "Ciudad, Pais",
            dates: "Ano - Ano",
            description: "Anade especialidad, modulos relevantes, certificaciones, practicas o logros academicos."
        }
    ],
    skills: [
        { id: "skill-1", name: "Comunicacion profesional", level: 8 },
        { id: "skill-2", name: "Gestion de proyectos", level: 8 },
        { id: "skill-3", name: "Herramientas digitales", level: 8 },
        { id: "skill-4", name: "Resolucion de problemas", level: 9 }
    ],
    aptitudes: [
        { id: "apt-1", text: "Autonomia y responsabilidad en la ejecucion de tareas." },
        { id: "apt-2", text: "Aprendizaje rapido y adaptacion a nuevos entornos." },
        { id: "apt-3", text: "Comunicacion clara y orientacion a resultados." }
    ]
};

const DEFAULT_DESIGN_DATA = {
    template: "split-left", // split-left, split-right, modern-single, creative-grid
    theme: "navy", // navy, emerald, purple, charcoal, warm, custom
    colors: {
        primary: "#1e3a8a",
        secondary: "#0ea5e9",
        sidebarBg: "#f8fafc",
        textMain: "#1e293b"
    },
    font: "Outfit",
    fontScale: 1.0,
    spacingScale: 1.0,
    margins: 8,
    togglePhoto: true,
    toggleSkillsRating: true,
    toggleAptitudeBullets: true,
    divider: "solid", // solid, thick, double, none
    avatarShape: "circle", // circle, squircle, square, hexagon
    toggleHeaderWave: true,
    atsMode: false,
    chartType: "none", // none, radar, radial-progress
    radarData: [
        { label: "Comunicacion", val: 8 },
        { label: "Gestion", val: 8 },
        { label: "Analisis", val: 9 },
        { label: "Herramientas", val: 8 },
        { label: "Autonomia", val: 9 }
    ],
    radialData: {
        label: "Ajuste al rol",
        percent: 85
    },
    avatarZoom: 1.0,
    avatarX: 50,
    avatarY: 50,
    avatarFit: "cover"
};

const TECHNICAL_CV_MIGRATION_VERSION = "2026-06-21-product-sanitized";
const STORAGE_KEYS = {
    cv: "curriculum_studio_data",
    design: "curriculum_studio_design",
    migration: "curriculum_studio_migration",
    hostCurrentVersion: "cvbuilder_host_current_version"
};
const HOSTED_VERSIONS_API = "/api/versions";
const AUTH_API = "/api/auth";
const HOSTED_VERSION_NAME_MAX_LENGTH = 96;
const HOSTED_VERSION_FETCH_TIMEOUT_MS = 8000;
const PDF_MAX_EXPORT_BYTES = 5 * 1024 * 1024;
const PDF_EXPORT_PROFILES = [
    { scale: 3, quality: 0.94 },
    { scale: 2.6, quality: 0.9 },
    { scale: 2.25, quality: 0.86 },
    { scale: 2, quality: 0.82 },
    { scale: 1.75, quality: 0.78 },
    { scale: 1.5, quality: 0.72 }
];

// Global State
let state = {
    cv: JSON.parse(JSON.stringify(DEFAULT_CV_DATA)),
    design: JSON.parse(JSON.stringify(DEFAULT_DESIGN_DATA)),
    zoom: 100
};
let hostedVersionState = {
    versions: [],
    selectedId: "",
    currentId: ""
};
let authState = {
    authenticated: false,
    setupRequired: false,
    registrationAllowed: false,
    user: null,
    mode: "login"
};
let hostState = {
    available: false,
    checked: false
};
let agentAccessState = {
    keys: []
};
let activeStoragePrefix = "";

// Preset Theme Color Mappings
const THEME_COLORS = {
    navy: { primary: "#1e3a8a", secondary: "#0ea5e9", sidebarBg: "#f8fafc", textMain: "#1e293b" },
    emerald: { primary: "#064e3b", secondary: "#10b981", sidebarBg: "#f0fdf4", textMain: "#0f172a" },
    purple: { primary: "#4c1d95", secondary: "#8b5cf6", sidebarBg: "#faf5ff", textMain: "#1e1b4b" },
    charcoal: { primary: "#1f2937", secondary: "#4b5563", sidebarBg: "#f9fafb", textMain: "#111827" },
    warm: { primary: "#7c2d12", secondary: "#f97316", sidebarBg: "#fff7ed", textMain: "#27272a" }
};

// App Initialization
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeApp);
} else {
    initializeApp();
}

async function initializeApp() {
    try {
        loadSavedData();
        initUIControls();
        syncEditorControls();
        renderPreview();
        updateZoom();
        await refreshAuthStatus({ requireAccess: false });
    } catch (e) {
        console.error("CRITICAL ERROR IN INITIALIZEAPP:", e.message, e.stack);
    }
}

function getStorageKey(key) {
    return `${activeStoragePrefix}${key}`;
}

function getStarterCvData() {
    return JSON.parse(JSON.stringify(DEFAULT_CV_DATA));
}

function resetStateForActiveUser() {
    state.cv = getStarterCvData();
    state.design = JSON.parse(JSON.stringify(DEFAULT_DESIGN_DATA));
    hostedVersionState.selectedId = "";
    hostedVersionState.currentId = "";
}

// Load configuration from local storage if available, merging with defaults to prevent missing keys
function loadSavedData() {
    let savedCv = null;
    let savedDesign = null;
    const starterCv = getStarterCvData();
    try {
        savedCv = localStorage.getItem(getStorageKey(STORAGE_KEYS.cv));
        savedDesign = localStorage.getItem(getStorageKey(STORAGE_KEYS.design));
    } catch (e) {
        console.error("Storage access error (possibly headless or privacy settings):", e.message);
    }
    
    if (savedCv) {
        try {
            const parsed = JSON.parse(savedCv);
            state.cv = mergeObjects(starterCv, parsed);
        } catch (e) {
            console.error("Error loading CV data:", e);
        }
    } else {
        state.cv = starterCv;
    }
    if (savedDesign) {
        try {
            const parsed = JSON.parse(savedDesign);
            state.design = mergeObjects(DEFAULT_DESIGN_DATA, parsed);
        } catch (e) {
            console.error("Error loading design data:", e);
        }
    } else {
        state.design = JSON.parse(JSON.stringify(DEFAULT_DESIGN_DATA));
    }
    normalizeDesignData();
    loadHostedCurrentVersionMarker();
    applyTechnicalCvMigration();
}

function loadHostedCurrentVersionMarker() {
    try {
        hostedVersionState.currentId = localStorage.getItem(getStorageKey(STORAGE_KEYS.hostCurrentVersion)) || "";
    } catch (e) {
        console.error("Host current version read error:", e.message);
    }
}

function setHostedCurrentVersion(id) {
    hostedVersionState.currentId = id || "";
    try {
        if (hostedVersionState.currentId) {
            localStorage.setItem(getStorageKey(STORAGE_KEYS.hostCurrentVersion), hostedVersionState.currentId);
        } else {
            localStorage.removeItem(getStorageKey(STORAGE_KEYS.hostCurrentVersion));
        }
    } catch (e) {
        console.error("Host current version save error:", e.message);
    }
}

function applyTechnicalCvMigration() {
    const oldCvSignals = [
        state.cv?.personal?.role?.includes("Diseñador Especializado en Diseño de Producto"),
        state.cv?.profile?.includes("diseño de productos innovadores"),
        state.cv?.skills?.[0]?.name?.includes("Diseño parametrico Solidworks")
    ];
    if (!oldCvSignals.some(Boolean)) return;

    try {
        if (localStorage.getItem(getStorageKey(STORAGE_KEYS.migration)) === TECHNICAL_CV_MIGRATION_VERSION) return;
    } catch (e) {
        console.error("Storage migration marker read error:", e.message);
    }

    state.cv.personal = {
        ...state.cv.personal,
        role: DEFAULT_CV_DATA.personal.role,
        phone: DEFAULT_CV_DATA.personal.phone,
        address: DEFAULT_CV_DATA.personal.address,
        website: DEFAULT_CV_DATA.personal.website
    };
    state.cv.profile = DEFAULT_CV_DATA.profile;
    state.cv.experience = JSON.parse(JSON.stringify(DEFAULT_CV_DATA.experience));
    state.cv.skills = JSON.parse(JSON.stringify(DEFAULT_CV_DATA.skills));
    state.cv.aptitudes = JSON.parse(JSON.stringify(DEFAULT_CV_DATA.aptitudes));
    state.design.radarData = JSON.parse(JSON.stringify(DEFAULT_DESIGN_DATA.radarData));
    state.design.radialData = JSON.parse(JSON.stringify(DEFAULT_DESIGN_DATA.radialData));

    try {
        localStorage.setItem(getStorageKey(STORAGE_KEYS.migration), TECHNICAL_CV_MIGRATION_VERSION);
        localStorage.setItem(getStorageKey(STORAGE_KEYS.cv), JSON.stringify(state.cv));
        localStorage.setItem(getStorageKey(STORAGE_KEYS.design), JSON.stringify(state.design));
    } catch (e) {
        console.error("Storage migration save error:", e.message);
    }
}

function normalizeDesignData() {
    state.design.atsMode = state.design.atsMode === true;
    const margins = Number(state.design.margins);
    if (!Number.isFinite(margins)) {
        state.design.margins = DEFAULT_DESIGN_DATA.margins;
    } else if (margins === 20) {
        // Older saves used 20mm by default, which double-counted with the
        // template column padding and left too much unused paper in the PDF.
        state.design.margins = DEFAULT_DESIGN_DATA.margins;
    }
}

// Deep merge utility to safe guard local storage states
function mergeObjects(target, source) {
    if (!source) return JSON.parse(JSON.stringify(target));
    const result = JSON.parse(JSON.stringify(target));
    
    for (let key in source) {
        if (source[key] !== null && source[key] !== undefined) {
            if (typeof source[key] === 'object' && !Array.isArray(source[key])) {
                result[key] = mergeObjects(result[key] || {}, source[key]);
            } else {
                result[key] = source[key];
            }
        }
    }
    return result;
}

// Save config to local storage
function saveToLocalStorage() {
    try {
        localStorage.setItem(getStorageKey(STORAGE_KEYS.cv), JSON.stringify(state.cv));
        localStorage.setItem(getStorageKey(STORAGE_KEYS.design), JSON.stringify(state.design));
        showToast("¡Borrador guardado localmente en tu navegador!");
    } catch (e) {
        console.error("Storage save error:", e.message);
        showToast("Error al guardar localmente: almacenamiento no disponible", true);
    }
}

window.resetStateToDefault = () => {
    try {
        localStorage.removeItem(getStorageKey(STORAGE_KEYS.cv));
        localStorage.removeItem(getStorageKey(STORAGE_KEYS.design));
    } catch (e) {
        console.error("Storage clear error:", e.message);
    }
    state.cv = JSON.parse(JSON.stringify(DEFAULT_CV_DATA));
    state.design = JSON.parse(JSON.stringify(DEFAULT_DESIGN_DATA));
    syncEditorControls();
    renderPreview();
    showToast("Plantilla restablecida a los valores por defecto.");
};

// Trigger browser toast alerts
function showToast(message, isError = false) {
    const toast = document.getElementById("toast");
    if (!toast) {
        console.log("Toast:", message);
        return;
    }
    toast.className = `toast ${isError ? 'error' : ''} show`;
    const msgEl = toast.querySelector(".toast-message");
    const iconEl = toast.querySelector(".toast-icon");
    if (msgEl) msgEl.innerText = message;
    if (iconEl) iconEl.className = isError ? "fa-solid fa-triangle-exclamation" : "fa-solid fa-circle-check";
    
    setTimeout(() => {
        toast.classList.remove("show");
    }, 3500);
}

// Initialize Interactive Controls in the Dashboard Sidebar
function initUIControls() {
    const addListener = (id, event, callback) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener(event, callback);
    };

    // Tab Switching
    const tabBtns = document.querySelectorAll(".tab-btn");
    tabBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            tabBtns.forEach(b => b.classList.remove("active"));
            document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
            
            btn.classList.add("active");
            const targetContent = document.getElementById(btn.dataset.tab);
            if (targetContent) targetContent.classList.add("active");
        });
    });

    // Accordions
    const accordionHeaders = document.querySelectorAll(".accordion-header");
    accordionHeaders.forEach(header => {
        header.addEventListener("click", () => {
            const item = header.parentElement;
            if (item) item.classList.toggle("expanded");
        });
    });

    // Input listeners to sync data
    // Text bindings (Personal Details)
    bindInput("input-name", "cv.personal.name");
    bindInput("input-role", "cv.personal.role");
    bindInput("input-email", "cv.personal.email");
    bindInput("input-phone", "cv.personal.phone");
    bindInput("input-address", "cv.personal.address");
    bindInput("input-website", "cv.personal.website");
    bindInput("input-instagram", "cv.personal.instagram");
    bindInput("input-portfolio", "cv.personal.portfolioUrl");
    
    // Profile
    bindInput("input-profile", "cv.profile");

    // Design Bindings
    bindInput("select-font", "design.font");
    
    // Sliders
    bindRangeInput("range-font-scale", "design.fontScale", "val-font-scale");
    bindRangeInput("range-spacing-scale", "design.spacingScale", "val-spacing-scale");
    bindRangeInput("range-margins", "design.margins", "val-margins");
    
    // Avatar crop adjustments
    bindRangeInput("range-avatar-zoom", "design.avatarZoom", "val-avatar-zoom");
    bindRangeInput("range-avatar-x", "design.avatarX", "val-avatar-x");
    bindRangeInput("range-avatar-y", "design.avatarY", "val-avatar-y");
    bindInput("select-avatar-fit", "design.avatarFit");

    // Color Pickers
    bindColorPicker("color-primary", "color-primary-text", "design.colors.primary");
    bindColorPicker("color-secondary", "color-secondary-text", "design.colors.secondary");
    bindColorPicker("color-sidebar-bg", "color-sidebar-bg-text", "design.colors.sidebarBg");
    bindColorPicker("color-text-main", "color-text-main-text", "design.colors.textMain");

    // Toggles / Switch switches
    bindToggle("toggle-photo", "design.togglePhoto");
    bindToggle("toggle-skills-rating", "design.toggleSkillsRating");
    bindToggle("toggle-aptitude-bullets", "design.toggleAptitudeBullets");
    bindToggle("toggle-header-wave", "design.toggleHeaderWave");
    bindAtsModeToggle();

    // Extra select layouts
    bindInput("select-divider", "design.divider");
    bindInput("select-avatar-shape", "design.avatarShape");

    // Chart Select Configuration
    const selectChart = document.getElementById("select-chart-type");
    if (selectChart) {
        selectChart.addEventListener("change", (e) => {
            state.design.chartType = e.target.value;
            toggleChartSettings(e.target.value);
            renderPreview();
        });
    }

    // Radar values controls listeners
    for(let i=1; i<=5; i++) {
        const lbl = document.getElementById(`radar-label-${i}`);
        const val = document.getElementById(`radar-val-${i}`);
        if (lbl) {
            lbl.addEventListener("input", (e) => {
                state.design.radarData[i-1].label = e.target.value;
                renderPreview();
            });
        }
        if (val) {
            val.addEventListener("input", (e) => {
                state.design.radarData[i-1].val = Math.max(1, Math.min(10, parseInt(e.target.value) || 5));
                renderPreview();
            });
        }
    }

    // Radial configuration
    bindInput("radial-label", "design.radialData.label");
    const radialPercentRange = document.getElementById("radial-percent");
    if (radialPercentRange) {
        radialPercentRange.addEventListener("input", (e) => {
            state.design.radialData.percent = parseInt(e.target.value);
            renderPreview();
        });
    }

    // Preset themes click handler
    const presets = document.querySelectorAll(".theme-preset");
    presets.forEach(p => {
        p.addEventListener("click", () => {
            presets.forEach(pr => pr.classList.remove("active"));
            p.classList.add("active");
            
            const themeName = p.dataset.theme;
            state.design.theme = themeName;
            
            const customControls = document.getElementById("custom-color-controls");
            if (themeName === "custom") {
                if (customControls) customControls.style.display = "block";
            } else {
                if (customControls) customControls.style.display = "none";
                // Copy colors from preset Theme
                state.design.colors = { ...THEME_COLORS[themeName] };
                // Update picker inputs
                updateColorPickerUIValues();
            }
            renderPreview();
        });
    });

    // Template click handler
    const templates = document.querySelectorAll(".template-option");
    templates.forEach(t => {
        t.addEventListener("click", () => {
            templates.forEach(tr => tr.classList.remove("active"));
            t.classList.add("active");
            state.design.template = t.dataset.template;
            
            // Adjust canvas structure template classes
            const canvas = document.getElementById("paper-canvas");
            if (canvas) {
                canvas.className = `paper-canvas ${state.design.template}`;
            }
            
            renderPreview();
        });
    });

    // Repeater lists triggers (Add Experience, Education, Skills, Aptitudes)
    addListener("btn-add-experience", "click", addExperienceItem);
    addListener("btn-add-education", "click", addEducationItem);
    addListener("btn-add-skill", "click", addSkillItem);
    addListener("btn-add-aptitude", "click", addAptitudeItem);

    // Zoom Controls
    addListener("btn-zoom-in", "click", () => {
        if(state.zoom < 150) { state.zoom += 10; updateZoom(); }
    });
    addListener("btn-zoom-out", "click", () => {
        if(state.zoom > 50) { state.zoom -= 10; updateZoom(); }
    });
    addListener("btn-zoom-reset", "click", () => {
        state.zoom = 100; updateZoom();
    });

    // Avatar Upload Handler
    addListener("input-avatar", "change", handleAvatarUpload);
    addListener("btn-remove-avatar", "click", removeAvatar);

    // Export PDF Button
    addListener("btn-export-pdf", "click", exportCVToPDF);

    // Export JSON Configuration Backups
    addListener("btn-export-json", "click", exportJSONBackup);

    // Host-backed version manager
    addListener("btn-version-manager", "click", openHostedVersionManager);
    addListener("btn-save-quick", "click", quickSaveHostedVersion);
    addListener("btn-version-manager-close", "click", closeHostedVersionManager);
    addListener("btn-version-save-new", "click", saveNewHostedVersionFromManager);
    addListener("btn-version-load", "click", loadSelectedHostedVersion);
    addListener("btn-version-replace", "click", replaceSelectedHostedVersion);
    addListener("btn-version-rename", "click", renameSelectedHostedVersion);
    addListener("btn-version-delete", "click", deleteSelectedHostedVersion);
    addListener("btn-account", "click", () => openAuthModal(false));
    addListener("btn-auth-close", "click", closeAuthModal);
    addListener("btn-auth-logout", "click", logoutUser);
    addListener("btn-agent-access", "click", openAgentAccessModal);
    addListener("btn-agent-access-close", "click", closeAgentAccessModal);
    addListener("btn-agent-token-copy", "click", copyAgentToken);

    const authForm = document.getElementById("auth-form");
    if (authForm) {
        authForm.addEventListener("submit", handleAuthSubmit);
    }
    const createUserForm = document.getElementById("auth-create-user-form");
    if (createUserForm) {
        createUserForm.addEventListener("submit", handleCreateUserSubmit);
    }
    const agentKeyForm = document.getElementById("agent-key-form");
    if (agentKeyForm) {
        agentKeyForm.addEventListener("submit", handleAgentKeyCreate);
    }
    document.querySelectorAll(".auth-mode-btn").forEach(button => {
        button.addEventListener("click", () => {
            authState.mode = button.dataset.authMode === "register" ? "register" : "login";
            updateAuthUI();
            setAuthMessage(authState.mode === "register"
                ? "Crea una cuenta para guardar tus propios CVs en este host."
                : "Tu sesión protege las versiones Cloud de este host.");
        });
    });
    
    // Import JSON Configuration
    const importTrigger = document.getElementById("btn-import-trigger");
    const fileImport = document.getElementById("file-import");
    if (importTrigger && fileImport) {
        importTrigger.addEventListener("click", () => fileImport.click());
        fileImport.addEventListener("change", handleJSONImport);
    }

    // Save Borrador Local button
    addListener("btn-save-local", "click", saveToLocalStorage);

    // Real-Time double-click WYSIWYG sync from the preview canvas
    const canvas = document.getElementById("paper-canvas");
    if (canvas) {
        canvas.addEventListener("blur", (e) => {
            const path = e.target.getAttribute("data-path");
            if (path) {
                updateStateFromPath(path, e.target.innerText.trim());
                // Sync controls on sidebar back
                syncEditorControls();
            }
        }, true); // Use capture phase to handle it for dynamic elements

        // Handle profile paste without styles in contenteditable
        canvas.addEventListener("paste", (e) => {
            e.preventDefault();
            const text = e.clipboardData.getData("text/plain");
            document.execCommand("insertHTML", false, text);
        });
    }
}

// Helpers for data bindings
function updateStateFromPath(path, value) {
    const parts = path.split(".");
    let current = state;
    for (let i = 0; i < parts.length - 1; i++) {
        const part = parts[i];
        current = current[part];
    }
    
    const lastPart = parts[parts.length - 1];
    if (typeof current[lastPart] === "number") {
        current[lastPart] = Number(value);
    } else {
        current[lastPart] = value;
    }
}

function getStateFromPath(path) {
    const parts = path.split(".");
    let current = state;
    for (let part of parts) {
        if (current === undefined || current === null) return undefined;
        current = current[part];
    }
    return current;
}

function bindInput(inputId, path) {
    const input = document.getElementById(inputId);
    if (!input) return;
    input.addEventListener("input", (e) => {
        updateStateFromPath(path, e.target.value);
        renderPreview();
    });
}

function bindRangeInput(rangeId, statePath, valLabelId) {
    const range = document.getElementById(rangeId);
    const label = document.getElementById(valLabelId);
    if (!range) return;
    range.addEventListener("input", (e) => {
        const val = parseFloat(e.target.value);
        updateStateFromPath(statePath, val);
        if (label) label.innerText = val;
        renderPreview();
    });
}

function bindColorPicker(pickerId, textId, statePath) {
    const picker = document.getElementById(pickerId);
    const text = document.getElementById(textId);
    if (!picker || !text) return;
    
    picker.addEventListener("input", (e) => {
        const val = e.target.value;
        text.value = val;
        updateStateFromPath(statePath, val);
        renderPreview();
    });
    
    text.addEventListener("input", (e) => {
        const val = e.target.value;
        if (/^#[0-9A-F]{6}$/i.test(val)) {
            picker.value = val;
            updateStateFromPath(statePath, val);
            renderPreview();
        }
    });
}

function bindToggle(toggleId, statePath) {
    const checkbox = document.getElementById(toggleId);
    if (!checkbox) return;
    checkbox.addEventListener("change", (e) => {
        updateStateFromPath(statePath, e.target.checked);
        renderPreview();
    });
}

function bindAtsModeToggle() {
    const checkbox = document.getElementById("toggle-ats-mode");
    if (!checkbox) return;

    checkbox.addEventListener("change", (event) => {
        state.design.atsMode = event.target.checked;
        renderPreview();
        showToast(state.design.atsMode
            ? "Modo ATS activado: vista de una columna y PDF con texto seleccionable."
            : "Modo visual activado: se exportará el diseño normal.");
    });
}

function updateAtsModeUI() {
    const isAts = Boolean(state.design.atsMode);
    const checkbox = document.getElementById("toggle-ats-mode");
    const stateLabel = document.getElementById("ats-mode-state");
    const previewLabel = document.getElementById("preview-mode-label");
    const exportButton = document.getElementById("btn-export-pdf");
    const exportLabel = exportButton?.querySelector("span");

    if (checkbox) {
        checkbox.checked = isAts;
        checkbox.setAttribute("aria-checked", String(isAts));
    }
    if (stateLabel) stateLabel.textContent = isAts ? "ON" : "OFF";
    if (previewLabel) previewLabel.textContent = isAts
        ? "Vista ATS · una columna · texto seleccionable"
        : "Vista normal interactiva";
    if (exportButton) {
        exportButton.title = isAts
            ? "Exportar PDF ATS con texto seleccionable"
            : "Exportar el diseño visual a PDF";
    }
    if (exportLabel) exportLabel.textContent = isAts ? "Exportar PDF ATS" : "Exportar PDF";
}

// Sync values from State object back into the editor's panel inputs
function syncEditorControls() {
    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
    };
    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.innerText = text;
    };
    const setChecked = (id, checked) => {
        const el = document.getElementById(id);
        if (el) el.checked = checked;
    };

    // Text fields
    setVal("input-name", state.cv.personal.name);
    setVal("input-role", state.cv.personal.role);
    setVal("input-email", state.cv.personal.email);
    setVal("input-phone", state.cv.personal.phone);
    setVal("input-address", state.cv.personal.address);
    setVal("input-website", state.cv.personal.website);
    setVal("input-instagram", state.cv.personal.instagram);
    setVal("input-portfolio", state.cv.personal.portfolioUrl);
    setVal("input-profile", state.cv.profile);

    // Design
    setVal("select-font", state.design.font);
    setVal("select-divider", state.design.divider);
    setVal("select-avatar-shape", state.design.avatarShape);
    
    setVal("range-font-scale", state.design.fontScale);
    setText("val-font-scale", state.design.fontScale);
    
    setVal("range-spacing-scale", state.design.spacingScale);
    setText("val-spacing-scale", state.design.spacingScale);
    
    setVal("range-margins", state.design.margins);
    setText("val-margins", state.design.margins);

    // Avatar cropping sync
    setVal("range-avatar-zoom", state.design.avatarZoom !== undefined ? state.design.avatarZoom : 1.0);
    setText("val-avatar-zoom", state.design.avatarZoom !== undefined ? state.design.avatarZoom : 1.0);
    
    setVal("range-avatar-x", state.design.avatarX !== undefined ? state.design.avatarX : 50);
    setText("val-avatar-x", state.design.avatarX !== undefined ? state.design.avatarX : 50);
    
    setVal("range-avatar-y", state.design.avatarY !== undefined ? state.design.avatarY : 50);
    setText("val-avatar-y", state.design.avatarY !== undefined ? state.design.avatarY : 50);
    
    setVal("select-avatar-fit", state.design.avatarFit || "cover");

    // Colors UI
    updateColorPickerUIValues();

    // Presets Active indicator
    const presets = document.querySelectorAll(".theme-preset");
    presets.forEach(p => {
        if(p.dataset.theme === state.design.theme) {
            p.classList.add("active");
        } else {
            p.classList.remove("active");
        }
    });
    
    const customControls = document.getElementById("custom-color-controls");
    if(state.design.theme === "custom") {
        if (customControls) customControls.style.display = "block";
    } else {
        if (customControls) customControls.style.display = "none";
    }

    // Templates active class
    const templates = document.querySelectorAll(".template-option");
    templates.forEach(t => {
        if(t.dataset.template === state.design.template) {
            t.classList.add("active");
        } else {
            t.classList.remove("active");
        }
    });

    // Checkboxes / Toggles
    setChecked("toggle-photo", state.design.togglePhoto);
    setChecked("toggle-skills-rating", state.design.toggleSkillsRating);
    setChecked("toggle-aptitude-bullets", state.design.toggleAptitudeBullets);
    setChecked("toggle-header-wave", state.design.toggleHeaderWave);
    setChecked("toggle-ats-mode", state.design.atsMode);
    updateAtsModeUI();

    // Charts
    setVal("select-chart-type", state.design.chartType);
    toggleChartSettings(state.design.chartType);
    
    // Radial percent slider
    setVal("radial-percent", state.design.radialData.percent);
    setVal("radial-label", state.design.radialData.label);

    // Ensure radarData has at least 5 elements to prevent crashes
    if(!state.design.radarData) state.design.radarData = [];
    while(state.design.radarData.length < 5) {
        state.design.radarData.push({label: "Habilidad", val: 5});
    }

    // Radar input fields values
    for(let i=1; i<=5; i++) {
        setVal(`radar-label-${i}`, state.design.radarData[i-1].label);
        setVal(`radar-val-${i}`, state.design.radarData[i-1].val);
    }

    // Avatar preview sync
    const avatarImg = document.getElementById("avatar-preview-img");
    const avatarPlaceholder = document.querySelector(".avatar-preview-container i");
    if (avatarImg && avatarPlaceholder) {
        if(state.cv.personal.avatar) {
            avatarImg.src = state.cv.personal.avatar;
            avatarImg.style.display = "block";
            avatarPlaceholder.style.display = "none";
        } else {
            avatarImg.style.display = "none";
            avatarPlaceholder.style.display = "block";
        }
    }

    // Render experience / skills / aptitudes lists on sidebar
    renderSidebarRepeaters();
}

function updateColorPickerUIValues() {
    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
    };
    if (state.design.colors) {
        setVal("color-primary", state.design.colors.primary);
        setVal("color-primary-text", state.design.colors.primary);
        setVal("color-secondary", state.design.colors.secondary);
        setVal("color-secondary-text", state.design.colors.secondary);
        setVal("color-sidebar-bg", state.design.colors.sidebarBg);
        setVal("color-sidebar-bg-text", state.design.colors.sidebarBg);
        setVal("color-text-main", state.design.colors.textMain);
        setVal("color-text-main-text", state.design.colors.textMain);
    }
}

function toggleChartSettings(chartType) {
    document.querySelectorAll(".chart-settings-block").forEach(b => b.style.display = "none");
    const radarBlock = document.getElementById("chart-settings-radar");
    const radialBlock = document.getElementById("chart-settings-radial");
    if(chartType === "radar" && radarBlock) {
        radarBlock.style.display = "block";
    } else if (chartType === "radial-progress" && radialBlock) {
        radialBlock.style.display = "block";
    }
}

// ----------------------------------------------------
// Repeaters renderers for Sidebar Editors
// ----------------------------------------------------
function renderSidebarRepeaters() {
    // Experience Repeater
    const expContainer = document.getElementById("experience-list");
    if (expContainer) {
        expContainer.innerHTML = "";
        state.cv.experience.forEach((item, index) => {
            const div = document.createElement("div");
            div.className = "repeater-item";
            div.innerHTML = `
                <div class="repeater-item-header">
                    <span class="repeater-title">${escapeHtml(item.jobTitle || 'Nueva Experiencia')} (${escapeHtml(item.company || 'Empresa')})</span>
                    <div class="repeater-actions">
                        <button class="btn-icon-sm" onclick="moveExperience(${index}, -1)" title="Subir"><i class="fa-solid fa-arrow-up"></i></button>
                        <button class="btn-icon-sm" onclick="moveExperience(${index}, 1)" title="Bajar"><i class="fa-solid fa-arrow-down"></i></button>
                        <button class="btn-icon-sm delete" onclick="deleteExperience(${index})" title="Eliminar"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
                <div class="form-group">
                    <input type="text" placeholder="Puesto / Título" value="${escapeAttribute(item.jobTitle)}" oninput="updateExperienceField(${index}, 'jobTitle', this.value)">
                </div>
                <div class="form-grid-2">
                    <div class="form-group">
                        <input type="text" placeholder="Empresa" value="${escapeAttribute(item.company)}" oninput="updateExperienceField(${index}, 'company', this.value)">
                    </div>
                    <div class="form-group">
                        <input type="text" placeholder="Ubicación" value="${escapeAttribute(item.location)}" oninput="updateExperienceField(${index}, 'location', this.value)">
                    </div>
                </div>
                <div class="form-group">
                    <input type="text" placeholder="Fechas (Ej. oct 2022 - presente)" value="${escapeAttribute(item.dates)}" oninput="updateExperienceField(${index}, 'dates', this.value)">
                </div>
                <div class="form-group">
                    <textarea placeholder="Descripción del puesto..." rows="3" oninput="updateExperienceField(${index}, 'description', this.value)">${escapeHtml(item.description)}</textarea>
                </div>
            `;
            expContainer.appendChild(div);
        });
    }

    // Education Repeater
    const educationContainer = document.getElementById("education-list");
    if (educationContainer) {
        educationContainer.innerHTML = "";
        state.cv.education.forEach((item, index) => {
            const div = document.createElement("div");
            div.className = "repeater-item";
            div.innerHTML = `
                <div class="repeater-item-header">
                    <span class="repeater-title">${escapeHtml(item.degree || 'Nueva Formación')} (${escapeHtml(item.institution || 'Institución')})</span>
                    <div class="repeater-actions">
                        <button class="btn-icon-sm" onclick="moveEducation(${index}, -1)" title="Subir"><i class="fa-solid fa-arrow-up"></i></button>
                        <button class="btn-icon-sm" onclick="moveEducation(${index}, 1)" title="Bajar"><i class="fa-solid fa-arrow-down"></i></button>
                        <button class="btn-icon-sm delete" onclick="deleteEducation(${index})" title="Eliminar"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
                <div class="form-group">
                    <input type="text" placeholder="Titulación, curso o certificación" value="${escapeAttribute(item.degree)}" oninput="updateEducationField(${index}, 'degree', this.value)">
                </div>
                <div class="form-grid-2">
                    <div class="form-group">
                        <input type="text" placeholder="Institución" value="${escapeAttribute(item.institution)}" oninput="updateEducationField(${index}, 'institution', this.value)">
                    </div>
                    <div class="form-group">
                        <input type="text" placeholder="Ubicación" value="${escapeAttribute(item.location)}" oninput="updateEducationField(${index}, 'location', this.value)">
                    </div>
                </div>
                <div class="form-group">
                    <input type="text" placeholder="Fechas (Ej. 2020 - 2024)" value="${escapeAttribute(item.dates)}" oninput="updateEducationField(${index}, 'dates', this.value)">
                </div>
                <div class="form-group">
                    <textarea placeholder="Especialidad, módulos, certificaciones o logros..." rows="3" oninput="updateEducationField(${index}, 'description', this.value)">${escapeHtml(item.description)}</textarea>
                </div>
            `;
            educationContainer.appendChild(div);
        });
    }

    // Skills Repeater
    const skillsContainer = document.getElementById("skills-list");
    if (skillsContainer) {
        skillsContainer.innerHTML = "";
        state.cv.skills.forEach((item, index) => {
            const div = document.createElement("div");
            div.className = "repeater-item";
            div.innerHTML = `
                <div class="repeater-item-header">
                    <span class="repeater-title">${escapeHtml(item.name || 'Nueva Habilidad')}</span>
                    <div class="repeater-actions">
                        <button class="btn-icon-sm" onclick="moveSkill(${index}, -1)" title="Subir"><i class="fa-solid fa-arrow-up"></i></button>
                        <button class="btn-icon-sm" onclick="moveSkill(${index}, 1)" title="Bajar"><i class="fa-solid fa-arrow-down"></i></button>
                        <button class="btn-icon-sm delete" onclick="deleteSkill(${index})" title="Eliminar"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
                <div class="form-group">
                    <input type="text" placeholder="Nombre de Habilidad" value="${escapeAttribute(item.name)}" oninput="updateSkillField(${index}, 'name', this.value)">
                </div>
                <div class="form-group">
                    <label>Nivel de Competencia: ${clampSkillLevel(item.level)}/10</label>
                    <input type="range" min="1" max="10" step="1" value="${clampSkillLevel(item.level)}" oninput="updateSkillField(${index}, 'level', this.value)">
                </div>
            `;
            skillsContainer.appendChild(div);
        });
    }

    // Aptitudes Repeater
    const aptContainer = document.getElementById("aptitudes-list");
    if (aptContainer) {
        aptContainer.innerHTML = "";
        state.cv.aptitudes.forEach((item, index) => {
            const div = document.createElement("div");
            div.className = "repeater-item";
            div.innerHTML = `
                <div class="repeater-item-header">
                    <span class="repeater-title">Aptitud #${index+1}</span>
                    <div class="repeater-actions">
                        <button class="btn-icon-sm" onclick="moveAptitude(${index}, -1)" title="Subir"><i class="fa-solid fa-arrow-up"></i></button>
                        <button class="btn-icon-sm" onclick="moveAptitude(${index}, 1)" title="Bajar"><i class="fa-solid fa-arrow-down"></i></button>
                        <button class="btn-icon-sm delete" onclick="deleteAptitude(${index})" title="Eliminar"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
                <div class="form-group">
                    <input type="text" placeholder="Aptitud / Habilidad Blanda" value="${escapeAttribute(item.text)}" oninput="updateAptitudeField(${index}, 'text', this.value)">
                </div>
            `;
            aptContainer.appendChild(div);
        });
    }
}

// Experience Actions
window.updateExperienceField = (index, field, value) => {
    state.cv.experience[index][field] = value;
    renderPreview();
};
window.deleteExperience = (index) => {
    state.cv.experience.splice(index, 1);
    syncEditorControls();
    renderPreview();
};
window.moveExperience = (index, direction) => {
    const target = index + direction;
    if(target >= 0 && target < state.cv.experience.length) {
        const temp = state.cv.experience[index];
        state.cv.experience[index] = state.cv.experience[target];
        state.cv.experience[target] = temp;
        syncEditorControls();
        renderPreview();
    }
};
function addExperienceItem() {
    state.cv.experience.push({
        id: `exp-${Date.now()}`,
        jobTitle: "",
        company: "",
        location: "",
        dates: "",
        description: ""
    });
    syncEditorControls();
    renderPreview();
    // Scroll down to new item
    const el = document.getElementById("experience-list");
    if (el && el.lastElementChild) {
        el.lastElementChild.scrollIntoView({ behavior: 'smooth' });
    }
}

// Education Actions
window.updateEducationField = (index, field, value) => {
    state.cv.education[index][field] = value;
    renderPreview();
};
window.deleteEducation = (index) => {
    state.cv.education.splice(index, 1);
    syncEditorControls();
    renderPreview();
};
window.moveEducation = (index, direction) => {
    const target = index + direction;
    if(target >= 0 && target < state.cv.education.length) {
        const temp = state.cv.education[index];
        state.cv.education[index] = state.cv.education[target];
        state.cv.education[target] = temp;
        syncEditorControls();
        renderPreview();
    }
};
function addEducationItem() {
    state.cv.education.push({
        id: `edu-${Date.now()}`,
        degree: "",
        institution: "",
        location: "",
        dates: "",
        description: ""
    });
    syncEditorControls();
    renderPreview();
    const el = document.getElementById("education-list");
    if (el && el.lastElementChild) {
        el.lastElementChild.scrollIntoView({ behavior: 'smooth' });
    }
}

// Skills Actions
window.updateSkillField = (index, field, value) => {
    if (field === 'level') value = parseInt(value);
    state.cv.skills[index][field] = value;
    if(field === 'level') {
        // Just update labels quickly without full redrawing list to avoid range losing focus
        syncEditorControls();
    }
    renderPreview();
};
window.deleteSkill = (index) => {
    state.cv.skills.splice(index, 1);
    syncEditorControls();
    renderPreview();
};
window.moveSkill = (index, direction) => {
    const target = index + direction;
    if(target >= 0 && target < state.cv.skills.length) {
        const temp = state.cv.skills[index];
        state.cv.skills[index] = state.cv.skills[target];
        state.cv.skills[target] = temp;
        syncEditorControls();
        renderPreview();
    }
};
function addSkillItem() {
    state.cv.skills.push({
        id: `skill-${Date.now()}`,
        name: "",
        level: 5
    });
    syncEditorControls();
    renderPreview();
}

// Aptitudes Actions
window.updateAptitudeField = (index, field, value) => {
    state.cv.aptitudes[index][field] = value;
    renderPreview();
};
window.deleteAptitude = (index) => {
    state.cv.aptitudes.splice(index, 1);
    syncEditorControls();
    renderPreview();
};
window.moveAptitude = (index, direction) => {
    const target = index + direction;
    if(target >= 0 && target < state.cv.aptitudes.length) {
        const temp = state.cv.aptitudes[index];
        state.cv.aptitudes[index] = state.cv.aptitudes[target];
        state.cv.aptitudes[target] = temp;
        syncEditorControls();
        renderPreview();
    }
};
function addAptitudeItem() {
    state.cv.aptitudes.push({
        id: `apt-${Date.now()}`,
        text: ""
    });
    syncEditorControls();
    renderPreview();
}

// ----------------------------------------------------
// Avatar Upload Base64 conversion
// ----------------------------------------------------
function handleAvatarUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
        alert("Selecciona un archivo de imagen válido.");
        e.target.value = "";
        return;
    }

    const reader = new FileReader();
    reader.onload = function(evt) {
        state.cv.personal.avatar = evt.target.result;
        state.design.togglePhoto = true;
        syncEditorControls();
        renderPreview();
        e.target.value = "";
    };
    reader.readAsDataURL(file);
}
function removeAvatar() {
    state.cv.personal.avatar = "";
    syncEditorControls();
    renderPreview();
}

// ----------------------------------------------------
// Zoom Actions
// ----------------------------------------------------
function updateZoom() {
    const canvas = document.getElementById("paper-canvas");
    canvas.style.transform = `scale(${state.zoom / 100})`;
    document.getElementById("zoom-value").innerText = `${state.zoom}%`;
}

// ----------------------------------------------------
function waitForExportImages(root) {
    const images = Array.from(root.querySelectorAll("img"));
    return Promise.all(images.map(img => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();

        const decodePromise = typeof img.decode === "function"
            ? img.decode().catch(() => undefined)
            : new Promise(resolve => {
                img.addEventListener("load", resolve, { once: true });
                img.addEventListener("error", resolve, { once: true });
            });

        return Promise.race([
            decodePromise,
            new Promise(resolve => setTimeout(resolve, 3000))
        ]);
    }));
}

function clampExportNumber(value, min, max, fallback) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return fallback;
    return Math.min(max, Math.max(min, numericValue));
}

function createAvatarExportCanvas(img, containerRect, scale) {
    const sourceWidth = img.naturalWidth;
    const sourceHeight = img.naturalHeight;
    const cssWidth = containerRect.width;
    const cssHeight = containerRect.height;

    if (!sourceWidth || !sourceHeight || !cssWidth || !cssHeight) return null;

    const exportScale = clampExportNumber(scale, 2, 8, 4);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(cssWidth * exportScale));
    canvas.height = Math.max(1, Math.round(cssHeight * exportScale));

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(exportScale, exportScale);

    const fit = state.design.avatarFit === "contain" ? "contain" : "cover";
    const fitScale = fit === "contain"
        ? Math.min(cssWidth / sourceWidth, cssHeight / sourceHeight)
        : Math.max(cssWidth / sourceWidth, cssHeight / sourceHeight);
    const fittedWidth = sourceWidth * fitScale;
    const fittedHeight = sourceHeight * fitScale;
    const positionX = clampExportNumber(state.design.avatarX, 0, 100, 50) / 100;
    const positionY = clampExportNumber(state.design.avatarY, 0, 100, 50) / 100;
    const zoom = clampExportNumber(state.design.avatarZoom, 0.1, 10, 1);

    const baseX = (cssWidth - fittedWidth) * positionX;
    const baseY = (cssHeight - fittedHeight) * positionY;
    const centerX = cssWidth / 2;
    const centerY = cssHeight / 2;
    const drawX = centerX + (baseX - centerX) * zoom;
    const drawY = centerY + (baseY - centerY) * zoom;
    const drawWidth = fittedWidth * zoom;
    const drawHeight = fittedHeight * zoom;

    ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);

    return canvas;
}

function renderAvatarExportImage(img, containerRect, scale) {
    const canvas = createAvatarExportCanvas(img, containerRect, scale);
    if (!canvas) return null;

    try {
        return canvas.toDataURL("image/png");
    } catch (err) {
        console.warn("Avatar export render skipped:", err);
        return null;
    }
}

function prepareAvatarExportImages(root, scale) {
    return Array.from(root.querySelectorAll(".cv-avatar-container")).map(container => {
        const img = container.querySelector(".cv-avatar-img");
        if (!img) return null;

        return renderAvatarExportImage(img, container.getBoundingClientRect(), scale);
    });
}

async function getAtsAvatarExportImage() {
    if (!state.design.togglePhoto || !state.cv.personal.avatar) return "";
    const container = document.querySelector(".ats-photo-frame");
    const img = container?.querySelector(".cv-avatar-img");
    if (!container || !img) return "";

    await waitForExportImages(container);
    const sourceCanvas = createAvatarExportCanvas(img, container.getBoundingClientRect(), 4);
    if (!sourceCanvas) return "";

    const clippedCanvas = document.createElement("canvas");
    clippedCanvas.width = sourceCanvas.width;
    clippedCanvas.height = sourceCanvas.height;
    const ctx = clippedCanvas.getContext("2d");
    if (!ctx) return "";
    const radius = Math.min(clippedCanvas.width, clippedCanvas.height) / 2;
    ctx.beginPath();
    ctx.arc(clippedCanvas.width / 2, clippedCanvas.height / 2, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sourceCanvas, 0, 0);
    return clippedCanvas.toDataURL("image/png");
}

async function mountAvatarExportImages(root, avatarExportImages) {
    const mounted = [];

    root.querySelectorAll(".cv-avatar-container").forEach((container, index) => {
        const img = container.querySelector(".cv-avatar-img");
        const exportSource = avatarExportImages[index];
        if (!img || !exportSource) return;

        mounted.push({
            img,
            src: img.getAttribute("src"),
            display: img.style.display,
            objectFit: img.style.objectFit,
            objectPosition: img.style.objectPosition,
            transform: img.style.transform,
            transformOrigin: img.style.transformOrigin,
            width: img.style.width,
            height: img.style.height
        });

        img.src = exportSource;
        img.style.display = "block";
        img.style.objectFit = "fill";
        img.style.objectPosition = "center center";
        img.style.transform = "none";
        img.style.transformOrigin = "center center";
        img.style.width = "100%";
        img.style.height = "100%";
    });

    await Promise.all(mounted.map(({ img }) => {
        if (typeof img.decode === "function") {
            return img.decode().catch(() => undefined);
        }
        if (img.complete) return Promise.resolve();
        return new Promise(resolve => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
        });
    }));

    return () => {
        mounted.forEach(({ img, src, display, objectFit, objectPosition, transform, transformOrigin, width, height }) => {
            if (src === null) {
                img.removeAttribute("src");
            } else {
                img.setAttribute("src", src);
            }
            img.style.display = display;
            img.style.objectFit = objectFit;
            img.style.objectPosition = objectPosition;
            img.style.transform = transform;
            img.style.transformOrigin = transformOrigin;
            img.style.width = width;
            img.style.height = height;
        });
    };
}

function buildPdfOptions(filename, profile) {
    return {
        margin: 0,
        filename: filename,
        image: { type: "jpeg", quality: profile.quality },
        enableLinks: true, // Make <a> tags clickable in the PDF
        pagebreak: {
            mode: ['css', 'legacy'],
            avoid: [
                '.cv-section-block',
                '.cv-experience-item',
                '.cv-education-item',
                '.cv-skill-item',
                '.cv-aptitude-item',
                '.cv-info-item',
                '.cv-avatar-container',
                '.cv-header-group'
            ]
        },
        html2canvas: {
            scale: profile.scale,
            useCORS: true,
            allowTaint: true,
            backgroundColor: "#ffffff",
            letterRendering: true,
            imageTimeout: 0,
            scrollY: 0,
            scrollX: 0,
            onclone: (clonedDocument) => {
                clonedDocument.querySelectorAll(".cv-avatar-container").forEach(container => {
                    const img = container.querySelector(".cv-avatar-img");
                    if (!img) return;

                    img.style.display = "block";
                    img.style.objectFit = "fill";
                    img.style.objectPosition = "center center";
                    img.style.transform = "none";
                    img.style.transformOrigin = "center center";
                    img.style.width = "100%";
                    img.style.height = "100%";
                    img.setAttribute("decoding", "sync");
                    img.style.imageRendering = "auto";
                });
            }
        },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait", compress: true }
    };
}

async function createPdfBlobForProfile(element, filename, profile) {
    let restoreAvatarExportImages = () => {};

    try {
        const avatarExportImages = prepareAvatarExportImages(element, profile.scale);
        restoreAvatarExportImages = await mountAvatarExportImages(element, avatarExportImages);
        const opt = buildPdfOptions(filename, profile);

        return await html2pdf().set(opt).from(element).toPdf().outputPdf("blob");
    } finally {
        restoreAvatarExportImages();
    }
}

async function createOptimizedPdfBlob(element, filename) {
    let smallestResult = null;

    for (const profile of PDF_EXPORT_PROFILES) {
        const blob = await createPdfBlobForProfile(element, filename, profile);
        const result = { blob, profile };

        if (!smallestResult || blob.size < smallestResult.blob.size) {
            smallestResult = result;
        }

        if (blob.size <= PDF_MAX_EXPORT_BYTES) {
            return { ...result, isWithinTarget: true };
        }

        showToast("Optimizando PDF para bajarlo de 5 MB...");
    }

    return { ...smallestResult, isWithinTarget: false };
}

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement("a");

    downloadAnchor.href = url;
    downloadAnchor.download = filename;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatFileSize(bytes) {
    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildPdfFilename(isAts = false) {
    const name = String(state.cv.personal.name || "Curriculum")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "") || "curriculum";
    return `${name}_${isAts ? "cv_ats" : "cv"}.pdf`;
}

async function createAtsPdfBlob() {
    const bootstrap = document.createElement("div");
    bootstrap.style.width = "1px";
    bootstrap.style.height = "1px";
    const worker = html2pdf().set({
        margin: 0,
        html2canvas: { scale: 1, backgroundColor: "#ffffff" },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait", compress: true }
    }).from(bootstrap).toPdf();
    const pdf = await worker.get("pdf");
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 18;
    const contentWidth = pageWidth - (margin * 2);
    let y = 18;
    const avatarImage = await getAtsAvatarExportImage();

    const cleanText = value => String(value || "").replace(/\s+/g, " ").trim();
    const ensureSpace = required => {
        if (y + required <= pageHeight - 16) return;
        pdf.addPage();
        y = 18;
    };
    const writeLines = (value, options = {}) => {
        const text = cleanText(value);
        if (!text) return;
        const fontSize = options.fontSize || 9.5;
        const lineHeight = options.lineHeight || fontSize * 0.42;
        const indent = options.indent || 0;
        pdf.setFont("helvetica", options.fontStyle || "normal");
        pdf.setFontSize(fontSize);
        pdf.setTextColor(20, 20, 20);
        const lines = pdf.splitTextToSize(text, contentWidth - indent);
        lines.forEach(line => {
            ensureSpace(lineHeight);
            const align = options.align === "center" ? "center" : "left";
            const x = align === "center" ? pageWidth / 2 : margin + indent;
            pdf.text(line, x, y, { align });
            y += lineHeight;
        });
        y += options.after ?? 2;
    };
    const writeSectionTitle = title => {
        ensureSpace(12);
        y += 2;
        pdf.setDrawColor(70, 70, 70);
        pdf.setLineWidth(0.25);
        pdf.line(margin, y, pageWidth - margin, y);
        y += 6;
        writeLines(title, { fontSize: 11, fontStyle: "bold", lineHeight: 5, after: 2 });
    };

    pdf.setProperties({
        title: `${cleanText(state.cv.personal.name)} - Currículum ATS`,
        subject: cleanText(state.cv.personal.role),
        keywords: state.cv.skills.map(item => cleanText(item.name)).filter(Boolean).join(", "),
        creator: "CVBuilder"
    });
    if (avatarImage) {
        const avatarSize = 30;
        pdf.addImage(avatarImage, "PNG", (pageWidth - avatarSize) / 2, y, avatarSize, avatarSize);
        y += avatarSize + 5;
    }
    writeLines(cleanText(state.cv.personal.name) || "Currículum", {
        fontSize: 18,
        fontStyle: "bold",
        lineHeight: 7,
        align: "center",
        after: 0
    });
    writeLines(state.cv.personal.role, {
        fontSize: 11,
        fontStyle: "bold",
        lineHeight: 5,
        align: "center",
        after: 2
    });
    const contact = [
        state.cv.personal.phone && `Teléfono: ${state.cv.personal.phone}`,
        state.cv.personal.email && `Correo: ${state.cv.personal.email}`,
        state.cv.personal.address && `Ubicación: ${state.cv.personal.address}`,
        state.cv.personal.website && `Web: ${state.cv.personal.website}`,
        state.cv.personal.portfolioUrl && `Portfolio: ${state.cv.personal.portfolioUrl}`,
        state.cv.personal.instagram && `Instagram: ${state.cv.personal.instagram}`
    ].filter(Boolean).join(" | ");
    writeLines(contact, { fontSize: 8.5, lineHeight: 4, after: 2 });

    if (cleanText(state.cv.profile)) {
        writeSectionTitle("PERFIL PROFESIONAL");
        writeLines(state.cv.profile);
    }
    if (state.cv.experience.length) {
        writeSectionTitle("EXPERIENCIA LABORAL");
        state.cv.experience.forEach(item => {
            ensureSpace(18);
            writeLines(item.jobTitle, { fontSize: 10.5, fontStyle: "bold", lineHeight: 4.6, after: 0.5 });
            writeLines([item.company, item.location, item.dates].map(cleanText).filter(Boolean).join(" | "), {
                fontSize: 8.8,
                fontStyle: "bold",
                lineHeight: 4,
                after: 1
            });
            writeLines(item.description, { after: 3 });
        });
    }
    if (state.cv.education.length) {
        writeSectionTitle("FORMACIÓN");
        state.cv.education.forEach(item => {
            ensureSpace(16);
            writeLines(item.degree, { fontSize: 10.5, fontStyle: "bold", lineHeight: 4.6, after: 0.5 });
            writeLines([item.institution, item.location, item.dates].map(cleanText).filter(Boolean).join(" | "), {
                fontSize: 8.8,
                fontStyle: "bold",
                lineHeight: 4,
                after: 1
            });
            writeLines(item.description, { after: 3 });
        });
    }
    if (state.cv.skills.length) {
        writeSectionTitle("COMPETENCIAS");
        state.cv.skills.forEach(item => writeLines(`- ${item.name}`, { lineHeight: 4.2, after: 0.5 }));
    }
    if (state.cv.aptitudes.length) {
        writeSectionTitle("APTITUDES");
        state.cv.aptitudes.forEach(item => writeLines(`- ${item.text}`, { lineHeight: 4.2, after: 0.5 }));
    }

    return pdf.output("blob");
}

function setPdfExportBusy(isBusy) {
    const button = document.getElementById("btn-export-pdf");
    if (!button) return;
    button.disabled = isBusy;
    button.setAttribute("aria-busy", String(isBusy));
}

// PDF Export via html2pdf
// ----------------------------------------------------
async function exportCVToPDF() {
    const element = document.getElementById("paper-canvas");
    if (!element) return;

    const isAts = Boolean(state.design.atsMode);
    const filename = buildPdfFilename(isAts);
    setPdfExportBusy(true);

    if (isAts) {
        showToast("Generando PDF ATS con texto seleccionable...");
        try {
            const blob = await createAtsPdfBlob();
            downloadBlob(blob, filename);
            showToast(`¡PDF ATS generado: ${formatFileSize(blob.size)}!`);
        } catch (err) {
            console.error("ATS PDF export error:", err);
            showToast("Error al exportar el PDF ATS", true);
        } finally {
            setPdfExportBusy(false);
        }
        return;
    }

    showToast("Generando PDF de alta calidad...");

    // Disable contenteditable attributes to avoid browser handles on PDF
    const editables = element.querySelectorAll('[contenteditable="true"]');
    editables.forEach(el => el.setAttribute("contenteditable", "false"));

    // Save original styles to restore them later
    const originalTransform = element.style.transform;
    const originalBoxShadow = element.style.boxShadow;
    const originalTransition = element.style.transition;

    // To prevent html2canvas from cropping the image when scrolled,
    // we temporarily make the viewport fully visible and unconstrained.
    const viewport = document.getElementById("paper-viewport");
    const originalOverflow = viewport ? viewport.style.overflow : "";
    const originalHeight = viewport ? viewport.style.height : "";
    const originalPadding = viewport ? viewport.style.padding : "";
    const originalJustifyContent = viewport ? viewport.style.justifyContent : "";
    const originalAlignItems = viewport ? viewport.style.alignItems : "";

    if (viewport) {
        viewport.style.overflow = "visible";
        viewport.style.height = "auto";
        // Remove padding to eliminate extra white margins in html2canvas screenshot
        viewport.style.padding = "0";
        viewport.style.justifyContent = "flex-start";
        viewport.style.alignItems = "flex-start";
    }

    // Temporarily reset styles for clean PDF capture
    element.style.transition = "none";
    element.style.transform = "none";
    element.style.boxShadow = "none";

    try {
        await waitForExportImages(element);
        const result = await createOptimizedPdfBlob(element, filename);
        downloadBlob(result.blob, filename);

        if (result.isWithinTarget) {
            showToast(`¡PDF generado: ${formatFileSize(result.blob.size)}!`);
        } else {
            showToast(`PDF generado en ${formatFileSize(result.blob.size)}; no fue posible bajarlo de 5 MB sin degradarlo más.`, true);
        }
    } catch (err) {
        console.error("PDF export error:", err);
        showToast("Error al exportar a PDF", true);
    } finally {
        if (viewport) {
            viewport.style.overflow = originalOverflow;
            viewport.style.height = originalHeight;
            viewport.style.padding = originalPadding;
            viewport.style.justifyContent = originalJustifyContent;
            viewport.style.alignItems = originalAlignItems;
        }
        element.style.transition = originalTransition;
        element.style.transform = originalTransform;
        element.style.boxShadow = originalBoxShadow;
        editables.forEach(el => el.setAttribute("contenteditable", "true"));
        setPdfExportBusy(false);
    }
}

// ----------------------------------------------------
// Backup Configuration JSON
// ----------------------------------------------------
function exportJSONBackup() {
    const configData = getCurrentConfigData();
    
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(configData, null, 4))}`;
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", jsonString);
    const filename = `${(state.cv.personal.name || 'CV').toLowerCase().replace(/\s+/g, '_')}_settings.json`;
    downloadAnchor.setAttribute("download", filename);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast("Ajustes exportados en formato JSON");
}

function getCurrentConfigData() {
    return {
        cv: state.cv,
        design: state.design
    };
}

function applyImportedConfig(imported) {
    if (!imported || typeof imported !== "object" || !imported.cv || !imported.design) {
        throw new Error("Formato de JSON inválido");
    }

    state.cv = mergeObjects(DEFAULT_CV_DATA, imported.cv);
    state.design = mergeObjects(DEFAULT_DESIGN_DATA, imported.design);
    normalizeDesignData();
    syncEditorControls();
    renderPreview();
}

function handleJSONImport(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(evt) {
        try {
            const imported = JSON.parse(evt.target.result);
            applyImportedConfig(imported);
            showToast("Configuración importada exitosamente");
        } catch (err) {
            console.error(err);
            showToast(err.message || "Error al leer el archivo JSON", true);
        }
    };
    reader.readAsText(file);
    e.target.value = ""; // reset file input
}

async function fetchAuthJson(path, options = {}) {
    const response = await fetch(path, {
        ...options,
        credentials: "same-origin",
        headers: {
            "Accept": "application/json",
            ...(options.headers || {})
        }
    });
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
        ? await response.json()
        : { message: await response.text() };

    if (!response.ok) {
        throw new Error(payload.message || payload.error || `Error HTTP ${response.status}`);
    }

    return payload;
}

function updateAuthUI() {
    const accountLabel = document.getElementById("account-label");
    if (accountLabel) {
        accountLabel.textContent = authState.authenticated
            ? authState.user?.displayName || authState.user?.username || "Cuenta"
            : "Acceso";
    }

    const subtitle = document.getElementById("auth-subtitle");
    if (subtitle) {
        subtitle.textContent = authState.setupRequired
            ? "Crea el primer usuario administrador para activar versiones privadas."
            : authState.mode === "register"
                ? "Crea tu cuenta para guardar curriculums privados en este host."
                : "Inicia sesión para usar versiones Cloud privadas.";
    }

    const title = document.getElementById("auth-title");
    if (title) {
        title.textContent = authState.setupRequired
            ? "Configurar acceso"
            : authState.mode === "register"
                ? "Registrarse"
                : "Acceso a CVBuilder";
    }

    const displayNameGroup = document.getElementById("auth-display-name-group");
    if (displayNameGroup) displayNameGroup.style.display = authState.setupRequired || authState.mode === "register" ? "block" : "none";

    const modeTabs = document.getElementById("auth-mode-tabs");
    if (modeTabs) modeTabs.style.display = authState.authenticated || authState.setupRequired || !authState.registrationAllowed ? "none" : "grid";
    document.querySelectorAll(".auth-mode-btn").forEach(button => {
        if (button.dataset.authMode === "register") {
            button.style.display = authState.registrationAllowed ? "" : "none";
        }
        button.classList.toggle("active", button.dataset.authMode === authState.mode);
    });

    const submit = document.getElementById("btn-auth-submit");
    if (submit) {
        submit.innerHTML = authState.setupRequired
            ? '<i class="fa-solid fa-user-plus"></i> Crear administrador'
            : authState.mode === "register"
                ? '<i class="fa-solid fa-user-plus"></i> Crear cuenta'
                : '<i class="fa-solid fa-right-to-bracket"></i> Entrar';
    }

    const userCard = document.getElementById("auth-user-card");
    const form = document.getElementById("auth-form");
    const adminPanel = document.getElementById("auth-admin-panel");
    const currentUser = document.getElementById("auth-current-user");
    if (currentUser) currentUser.textContent = authState.user?.displayName || authState.user?.username || "Usuario";
    if (userCard) userCard.style.display = authState.authenticated ? "grid" : "none";
    if (form) form.style.display = authState.authenticated ? "none" : "grid";
    if (adminPanel) adminPanel.style.display = authState.authenticated && authState.user?.isAdmin ? "grid" : "none";
    updateHostedControls();
}

function updateHostedControls() {
    const hostedIds = ["btn-version-manager", "btn-save-quick", "btn-account"];
    for (const id of hostedIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        el.hidden = hostState.checked && !hostState.available;
        el.disabled = hostState.checked && !hostState.available;
    }
}

function setAuthMessage(message, kind = "") {
    const el = document.getElementById("auth-message");
    if (!el) return;
    el.textContent = message || "";
    el.className = `version-manager-message ${kind}`.trim();
}

function hasScopedLocalDraft() {
    try {
        return Boolean(localStorage.getItem(getStorageKey(STORAGE_KEYS.cv)));
    } catch {
        return false;
    }
}

async function loadLatestHostedVersionForUser() {
    try {
        await refreshHostedVersions();
        const latest = hostedVersionState.versions[0];
        if (!latest) return;
        const imported = await fetchHostedJson(`${HOSTED_VERSIONS_API}/${encodeURIComponent(latest.id)}`);
        applyImportedConfig(imported);
        saveToLocalStorage();
        setHostedCurrentVersion(latest.id);
    } catch (err) {
        console.error("Latest hosted version load skipped:", err);
    }
}

async function activateUserWorkspace(user, { loadLatest = false } = {}) {
    activeStoragePrefix = user?.id ? `cvbuilder_user_${user.id}_` : "";
    const hadLocalDraft = hasScopedLocalDraft();
    resetStateForActiveUser();
    loadSavedData();
    syncEditorControls();
    renderPreview();
    updateZoom();

    if (loadLatest && !hadLocalDraft) {
        await loadLatestHostedVersionForUser();
    } else if (authState.authenticated) {
        await refreshHostedVersions().catch(() => undefined);
    }
}

function openAuthModal(force = false) {
    const modal = document.getElementById("auth-modal");
    if (!modal) return;
    updateAuthUI();
    setAuthMessage(authState.authenticated ? "" : "Tu sesión protege las versiones Cloud de este host.");
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    if (!force && authState.authenticated) setAuthMessage("");
    if (authState.authenticated && authState.user?.isAdmin) {
        refreshUsersList().catch(err => {
            console.error("User list refresh error:", err);
            setAuthMessage("No se pudo cargar la lista de usuarios.", "error");
        });
    }
}

function closeAuthModal() {
    const modal = document.getElementById("auth-modal");
    if (!modal) return;
    if (!authState.authenticated) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
}

async function refreshAuthStatus({ requireAccess = true } = {}) {
    try {
        const status = await fetchAuthJson(`${AUTH_API}/status`);
        hostState = { available: true, checked: true };
        authState = {
            authenticated: Boolean(status.authenticated),
            setupRequired: Boolean(status.setupRequired),
            registrationAllowed: Boolean(status.registrationAllowed),
            user: status.user || null,
            mode: status.registrationAllowed ? authState.mode || "login" : "login"
        };
        updateAuthUI();
        if (authState.authenticated) {
            await activateUserWorkspace(authState.user, { loadLatest: true });
        }
        if (!authState.authenticated && (requireAccess || authState.setupRequired)) openAuthModal(true);
        if (authState.authenticated) closeAuthModal();
        return authState;
    } catch (err) {
        hostState = { available: false, checked: true };
        authState = { authenticated: false, setupRequired: false, registrationAllowed: false, user: null, mode: "login" };
        updateHostedControls();
        if (requireAccess) {
            console.error("Auth status error:", err);
            showToast("Este despliegue no tiene versiones Cloud activas.", true);
        }
        return authState;
    }
}

async function handleAuthSubmit(event) {
    event.preventDefault();
    const username = document.getElementById("input-auth-username")?.value || "";
    const password = document.getElementById("input-auth-password")?.value || "";
    const displayName = document.getElementById("input-auth-display-name")?.value || "";
    const endpoint = authState.setupRequired ? "setup" : authState.mode === "register" ? "register" : "login";

    try {
        setAuthMessage(authState.setupRequired ? "Creando acceso..." : authState.mode === "register" ? "Creando cuenta..." : "Entrando...");
        const response = await fetchAuthJson(`${AUTH_API}/${endpoint}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password, displayName })
        });
        authState = {
            authenticated: true,
            setupRequired: false,
            registrationAllowed: authState.registrationAllowed,
            user: response.user || null,
            mode: "login"
        };
        document.getElementById("input-auth-password").value = "";
        updateAuthUI();
        await activateUserWorkspace(authState.user, { loadLatest: true });
        closeAuthModal();
        showToast(`Sesión iniciada: ${authState.user?.displayName || authState.user?.username || "usuario"}`);
    } catch (err) {
        console.error("Auth submit error:", err);
        setAuthMessage(err.message || "No se pudo iniciar sesión.", "error");
    }
}

async function logoutUser() {
    closeAgentAccessModal();
    try {
        await fetchAuthJson(`${AUTH_API}/logout`, { method: "POST" });
    } catch (err) {
        console.error("Logout error:", err);
    }
    authState = {
        authenticated: false,
        setupRequired: false,
        registrationAllowed: authState.registrationAllowed,
        user: null,
        mode: "login"
    };
    activeStoragePrefix = "";
    agentAccessState = { keys: [] };
    hostedVersionState = { versions: [], selectedId: "", currentId: "" };
    setHostedCurrentVersion("");
    resetStateForActiveUser();
    syncEditorControls();
    renderPreview();
    updateAuthUI();
    renderHostedVersionList();
    openAuthModal(true);
    showToast("Sesión cerrada");
}

async function refreshUsersList() {
    const list = document.getElementById("auth-users-list");
    if (!list || !authState.user?.isAdmin) return;
    list.innerHTML = '<div class="version-empty">Cargando usuarios...</div>';
    const response = await fetchAuthJson("/api/users");
    const users = Array.isArray(response.users) ? response.users : [];
    if (!users.length) {
        list.innerHTML = '<div class="version-empty">No hay usuarios creados.</div>';
        return;
    }
    list.innerHTML = users.map(user => `
        <div class="version-row static">
            <strong>${escapeText(user.displayName || user.username)}</strong>
            <span>${escapeText(user.username)}${user.isAdmin ? " · admin" : ""}</span>
        </div>
    `).join("");
}

async function handleCreateUserSubmit(event) {
    event.preventDefault();
    const usernameInput = document.getElementById("input-new-user");
    const displayNameInput = document.getElementById("input-new-display-name");
    const passwordInput = document.getElementById("input-new-password");

    try {
        setAuthMessage("Creando usuario...");
        const response = await fetchAuthJson("/api/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                username: usernameInput?.value || "",
                displayName: displayNameInput?.value || "",
                password: passwordInput?.value || ""
            })
        });
        if (usernameInput) usernameInput.value = "";
        if (displayNameInput) displayNameInput.value = "";
        if (passwordInput) passwordInput.value = "";
        setAuthMessage(`Usuario creado: ${response.user?.username || "nuevo usuario"}`, "success");
        await refreshUsersList();
    } catch (err) {
        console.error("Create user error:", err);
        setAuthMessage(err.message || "No se pudo crear el usuario.", "error");
    }
}

function setAgentAccessMessage(message, kind = "") {
    const el = document.getElementById("agent-access-message");
    if (!el) return;
    el.textContent = message || "";
    el.className = `version-manager-message ${kind}`.trim();
}

async function openAgentAccessModal() {
    if (!authState.authenticated) {
        openAuthModal(true);
        return;
    }
    closeAuthModal();
    const modal = document.getElementById("agent-access-modal");
    if (!modal) return;
    const currentOnly = document.getElementById("input-agent-current-only");
    if (currentOnly) {
        currentOnly.checked = false;
        currentOnly.disabled = !hostedVersionState.currentId;
        currentOnly.title = hostedVersionState.currentId
            ? "La clave solo podrá acceder a la versión cargada"
            : "Carga o guarda una versión Cloud para limitar el acceso";
    }
    const tokenResult = document.getElementById("agent-token-result");
    const tokenValue = document.getElementById("agent-token-value");
    if (tokenResult) tokenResult.hidden = true;
    if (tokenValue) tokenValue.value = "";
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    setAgentAccessMessage("Las claves pueden revocarse en cualquier momento.");
    await refreshAgentKeys();
}

function closeAgentAccessModal() {
    const modal = document.getElementById("agent-access-modal");
    if (!modal) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    const tokenValue = document.getElementById("agent-token-value");
    const tokenResult = document.getElementById("agent-token-result");
    if (tokenValue) tokenValue.value = "";
    if (tokenResult) tokenResult.hidden = true;
}

async function refreshAgentKeys() {
    const list = document.getElementById("agent-key-list");
    if (list) list.innerHTML = '<div class="version-empty">Cargando claves...</div>';
    try {
        const response = await fetchAuthJson("/api/agent/keys");
        agentAccessState.keys = Array.isArray(response.keys) ? response.keys : [];
        renderAgentKeys();
    } catch (err) {
        console.error("Agent keys refresh error:", err);
        if (list) list.innerHTML = '<div class="version-empty">No se pudieron cargar las claves.</div>';
        setAgentAccessMessage(err.message || "No se pudieron cargar las claves.", "error");
    }
}

function renderAgentKeys() {
    const list = document.getElementById("agent-key-list");
    if (!list) return;
    if (!agentAccessState.keys.length) {
        list.innerHTML = '<div class="version-empty">Todavía no hay agentes autorizados.</div>';
        return;
    }
    list.innerHTML = agentAccessState.keys.map(key => {
        const status = key.revokedAt
            ? `Revocada · ${new Date(key.revokedAt).toLocaleString("es-ES")}`
            : key.expiresAt
                ? `Caduca · ${new Date(key.expiresAt).toLocaleString("es-ES")}`
                : "Sin caducidad";
        const scopeText = Array.isArray(key.scopes) ? key.scopes.join(", ") : "";
        const restriction = key.versionIds?.length ? ` · ${key.versionIds.length} versión limitada` : " · todas las versiones";
        return `
            <div class="version-row static agent-key-row">
                <div>
                    <strong>${escapeText(key.name || "Agente")}</strong>
                    <span>${escapeText(status)}${escapeText(restriction)}</span>
                    <span>${escapeText(scopeText)}</span>
                </div>
                ${key.revokedAt ? "" : `
                    <button type="button" class="btn btn-danger-outline btn-agent-revoke" data-agent-key-id="${escapeText(key.id)}">
                        Revocar
                    </button>
                `}
            </div>
        `;
    }).join("");
    list.querySelectorAll(".btn-agent-revoke").forEach(button => {
        button.addEventListener("click", () => revokeAgentKey(button.dataset.agentKeyId));
    });
}

async function handleAgentKeyCreate(event) {
    event.preventDefault();
    const nameInput = document.getElementById("input-agent-name");
    const expirySelect = document.getElementById("select-agent-expiry");
    const currentOnly = document.getElementById("input-agent-current-only");
    let scopes = ["versions:read", ...Array.from(
        document.querySelectorAll('input[name="agent-scope"]:checked'),
        input => input.value
    )];
    const expiryDays = Number(expirySelect?.value || 0);
    const expiresAt = expiryDays
        ? new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000).toISOString()
        : null;
    const versionIds = currentOnly?.checked && hostedVersionState.currentId
        ? [hostedVersionState.currentId]
        : [];
    if (versionIds.length) scopes = scopes.filter(scope => scope !== "versions:create");

    try {
        setAgentAccessMessage("Creando clave...");
        const response = await fetchAuthJson("/api/agent/keys", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: nameInput?.value || "Agente",
                scopes,
                versionIds,
                expiresAt
            })
        });
        const tokenResult = document.getElementById("agent-token-result");
        const tokenValue = document.getElementById("agent-token-value");
        if (tokenValue) tokenValue.value = response.token || "";
        if (tokenResult) tokenResult.hidden = false;
        if (nameInput) nameInput.value = "";
        setAgentAccessMessage("Clave creada. Copia el token ahora: no volverá a mostrarse.", "success");
        await refreshAgentKeys();
    } catch (err) {
        console.error("Agent key create error:", err);
        setAgentAccessMessage(err.message || "No se pudo crear la clave.", "error");
    }
}

async function revokeAgentKey(keyId) {
    if (!keyId || !confirm("¿Revocar esta clave? El agente perderá el acceso inmediatamente.")) return;
    try {
        setAgentAccessMessage("Revocando clave...");
        await fetchAuthJson(`/api/agent/keys/${encodeURIComponent(keyId)}`, { method: "DELETE" });
        setAgentAccessMessage("Clave revocada.", "success");
        await refreshAgentKeys();
    } catch (err) {
        console.error("Agent key revoke error:", err);
        setAgentAccessMessage(err.message || "No se pudo revocar la clave.", "error");
    }
}

async function copyAgentToken() {
    const tokenValue = document.getElementById("agent-token-value");
    if (!tokenValue?.value) return;
    try {
        await navigator.clipboard.writeText(tokenValue.value);
    } catch {
        tokenValue.select();
        document.execCommand("copy");
    }
    setAgentAccessMessage("Token copiado. Trátalo como una contraseña.", "success");
}

async function fetchHostedJson(path, options = {}, allowTokenPrompt = true) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), HOSTED_VERSION_FETCH_TIMEOUT_MS);

    try {
        const headers = {
            "Accept": "application/json",
            ...(options.headers || {})
        };
        const response = await fetch(path, { ...options, headers, signal: controller.signal, credentials: "same-origin" });

        if (response.status === 401 && allowTokenPrompt) {
            await refreshAuthStatus({ requireAccess: true });
            openAuthModal(true);
            throw new Error("Inicia sesión para usar versiones Cloud");
        }

        if (!response.ok) {
            const message = await response.text();
            throw new Error(message || `Error HTTP ${response.status}`);
        }

        return await response.json();
    } finally {
        clearTimeout(timeout);
    }
}

function buildHostedVersionDefaultName() {
    const role = state.cv?.personal?.role || "CV";
    const date = new Date().toLocaleString("es-ES", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    });
    return `${role} - ${date}`.slice(0, HOSTED_VERSION_NAME_MAX_LENGTH);
}

function getHostedVersionNameInput() {
    const input = document.getElementById("input-version-name");
    const value = input?.value?.trim();
    return (value || buildHostedVersionDefaultName()).slice(0, HOSTED_VERSION_NAME_MAX_LENGTH);
}

function getHostedVersionNameInputValue() {
    const input = document.getElementById("input-version-name");
    return (input?.value?.trim() || "").slice(0, HOSTED_VERSION_NAME_MAX_LENGTH);
}

function setHostedVersionNameInput(value) {
    const input = document.getElementById("input-version-name");
    if (input) input.value = value || buildHostedVersionDefaultName();
}

function getSelectedHostedVersion() {
    return hostedVersionState.versions.find(version => version.id === hostedVersionState.selectedId) || null;
}

function setHostedManagerMessage(message, kind = "") {
    const el = document.getElementById("version-manager-message");
    if (!el) return;

    el.textContent = message || "";
    el.className = `version-manager-message ${kind}`.trim();
}

async function createHostedVersion(name = getHostedVersionNameInput()) {
    const payload = {
        name,
        ...getCurrentConfigData()
    };
    return fetchHostedJson(HOSTED_VERSIONS_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
}

async function replaceHostedVersion(id, name) {
    const payload = {
        name,
        ...getCurrentConfigData()
    };
    return fetchHostedJson(`${HOSTED_VERSIONS_API}/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
}

async function renameHostedVersion(id, name) {
    return fetchHostedJson(`${HOSTED_VERSIONS_API}/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name })
    });
}

async function refreshHostedVersions() {
    const response = await fetchHostedJson(HOSTED_VERSIONS_API);
    hostedVersionState.versions = Array.isArray(response.versions) ? response.versions : [];

    if (hostedVersionState.selectedId && !hostedVersionState.versions.some(version => version.id === hostedVersionState.selectedId)) {
        hostedVersionState.selectedId = "";
    }

    renderHostedVersionList();
}

function renderHostedVersionList() {
    const list = document.getElementById("version-list");
    if (!list) return;

    if (!hostedVersionState.versions.length) {
        list.innerHTML = '<div class="version-empty">No hay versiones guardadas todavía.</div>';
        renderHostedVersionDetails();
        return;
    }

    list.innerHTML = hostedVersionState.versions.map(version => {
        const selectedClass = version.id === hostedVersionState.selectedId ? " selected" : "";
        const currentMarker = version.id === hostedVersionState.currentId ? " · Actual" : "";
        return `
            <button type="button" class="version-row${selectedClass}" data-version-id="${escapeAttribute(version.id)}">
                <strong>${escapeHtml(version.name || "Sin nombre")}${currentMarker}</strong>
                <span>${escapeHtml(version.role || "Sin título")}</span>
                <span>${escapeHtml(formatHostedVersionDate(version.updatedAt || version.createdAt))}</span>
            </button>
        `;
    }).join("");

    list.querySelectorAll(".version-row").forEach(row => {
        row.addEventListener("click", () => {
            hostedVersionState.selectedId = row.dataset.versionId || "";
            const selected = getSelectedHostedVersion();
            setHostedVersionNameInput(selected?.name || "");
            renderHostedVersionList();
        });
    });
    renderHostedVersionDetails();
}

function renderHostedVersionDetails() {
    const selected = getSelectedHostedVersion();
    const nameEl = document.getElementById("version-selected-name");
    const metaEl = document.getElementById("version-selected-meta");
    const loadBtn = document.getElementById("btn-version-load");
    const replaceBtn = document.getElementById("btn-version-replace");
    const renameBtn = document.getElementById("btn-version-rename");
    const deleteBtn = document.getElementById("btn-version-delete");
    const hasSelection = Boolean(selected);

    if (nameEl) nameEl.textContent = selected?.name || "Ninguna versión seleccionada";
    if (metaEl) {
        metaEl.textContent = selected
            ? `${selected.personalName || "Sin nombre"} · ${selected.role || "Sin título"} · ${formatHostedVersionDate(selected.updatedAt || selected.createdAt)}`
            : "Selecciona una versión para cargarla, reemplazarla, renombrarla o eliminarla.";
    }
    if (loadBtn) loadBtn.disabled = !hasSelection;
    if (replaceBtn) replaceBtn.disabled = !hasSelection;
    if (renameBtn) renameBtn.disabled = !hasSelection;
    if (deleteBtn) deleteBtn.disabled = !hasSelection;
}

async function openHostedVersionManager() {
    if (!hostState.available) {
        await refreshAuthStatus({ requireAccess: true });
        if (!hostState.available) return;
    }

    const modal = document.getElementById("version-manager-modal");
    if (modal) {
        modal.classList.add("open");
        modal.setAttribute("aria-hidden", "false");
    }

    setHostedVersionNameInput(buildHostedVersionDefaultName());
    setHostedManagerMessage("Cargando versiones del host...");
    try {
        await refreshHostedVersions();
        setHostedManagerMessage("");
    } catch (err) {
        console.error("Hosted versions refresh error:", err);
        setHostedManagerMessage("No se pudo cargar la lista del host.", "error");
        showToast("No se pudo conectar con el administrador Cloud", true);
    }
}

function closeHostedVersionManager() {
    const modal = document.getElementById("version-manager-modal");
    if (!modal) return;

    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
}

function formatHostedVersionDate(value) {
    if (!value) return "sin fecha";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "sin fecha";

    return date.toLocaleString("es-ES", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    });
}

async function saveNewHostedVersionFromManager() {
    try {
        setHostedManagerMessage("Guardando nueva versión...");
        const saved = await createHostedVersion();
        setHostedCurrentVersion(saved.id);
        hostedVersionState.selectedId = saved.id;
        await refreshHostedVersions();
        setHostedManagerMessage(`Guardado: ${saved.name}`, "success");
        showToast(`Versión guardada: ${saved.name}`);
    } catch (err) {
        console.error("Hosted version save error:", err);
        setHostedManagerMessage("No se pudo guardar la versión.", "error");
        showToast("No se pudo guardar en Cloud", true);
    }
}

async function loadSelectedHostedVersion() {
    const selected = getSelectedHostedVersion();
    if (!selected) return;

    try {
        setHostedManagerMessage("Cargando versión...");
        const imported = await fetchHostedJson(`${HOSTED_VERSIONS_API}/${encodeURIComponent(selected.id)}`);
        applyImportedConfig(imported);
        saveToLocalStorage();
        setHostedCurrentVersion(selected.id);
        setHostedVersionNameInput(imported.name || selected.name || "");
        await refreshHostedVersions();
        setHostedManagerMessage(`Cargado: ${imported.name || selected.name || "CV"}`, "success");
        showToast(`Versión cargada: ${imported.name || selected.name || "CV"}`);
        closeHostedVersionManager();
    } catch (err) {
        console.error("Hosted version load error:", err);
        setHostedManagerMessage("No se pudo cargar la versión seleccionada.", "error");
        showToast("No se pudo cargar desde Cloud", true);
    }
}

async function replaceSelectedHostedVersion() {
    const selected = getSelectedHostedVersion();
    if (!selected) return;

    try {
        setHostedManagerMessage("Reemplazando versión...");
        const saved = await replaceHostedVersion(selected.id, getHostedVersionNameInput() || selected.name);
        setHostedCurrentVersion(saved.id);
        hostedVersionState.selectedId = saved.id;
        await refreshHostedVersions();
        setHostedManagerMessage(`Reemplazado: ${saved.name}`, "success");
        showToast(`Versión reemplazada: ${saved.name}`);
    } catch (err) {
        console.error("Hosted version replace error:", err);
        setHostedManagerMessage("No se pudo reemplazar la versión.", "error");
        showToast("No se pudo reemplazar en Cloud", true);
    }
}

async function renameSelectedHostedVersion() {
    const selected = getSelectedHostedVersion();
    if (!selected) return;

    const name = getHostedVersionNameInputValue();
    if (!name) {
        setHostedManagerMessage("Escribe un nombre para renombrar la versión.", "error");
        return;
    }

    try {
        setHostedManagerMessage("Renombrando versión...");
        const saved = await renameHostedVersion(selected.id, name);
        hostedVersionState.selectedId = saved.id;
        await refreshHostedVersions();
        setHostedVersionNameInput(saved.name);
        setHostedManagerMessage(`Renombrado: ${saved.name}`, "success");
        showToast(`Versión renombrada: ${saved.name}`);
    } catch (err) {
        console.error("Hosted version rename error:", err);
        setHostedManagerMessage("No se pudo renombrar la versión.", "error");
        showToast("No se pudo renombrar en Cloud", true);
    }
}

async function deleteSelectedHostedVersion() {
    const selected = getSelectedHostedVersion();
    if (!selected) return;
    if (!window.confirm(`Eliminar "${selected.name}" del host?`)) return;

    try {
        setHostedManagerMessage("Eliminando versión...");
        await fetchHostedJson(`${HOSTED_VERSIONS_API}/${encodeURIComponent(selected.id)}`, {
            method: "DELETE"
        });
        if (hostedVersionState.currentId === selected.id) setHostedCurrentVersion("");
        hostedVersionState.selectedId = "";
        await refreshHostedVersions();
        setHostedManagerMessage("Versión eliminada.", "success");
        showToast("Versión eliminada de Cloud");
    } catch (err) {
        console.error("Hosted version delete error:", err);
        setHostedManagerMessage("No se pudo eliminar la versión.", "error");
        showToast("No se pudo eliminar de Cloud", true);
    }
}

async function quickSaveHostedVersion() {
    if (!hostState.available) {
        await refreshAuthStatus({ requireAccess: true });
        return;
    }

    if (!hostedVersionState.currentId) {
        await openHostedVersionManager();
        setHostedManagerMessage("Elige una versión para reemplazarla o guarda una versión nueva.", "error");
        return;
    }

    const current = hostedVersionState.versions.find(version => version.id === hostedVersionState.currentId);
    try {
        const saved = await replaceHostedVersion(hostedVersionState.currentId, current?.name || buildHostedVersionDefaultName());
        showToast(`Guardado rápido en Cloud: ${saved.name}`);
        await refreshHostedVersions();
    } catch (err) {
        console.error("Hosted quick save error:", err);
        showToast("No se pudo hacer guardado rápido en Cloud", true);
    }
}

// ----------------------------------------------------
// Radar Chart & SVG Helpers
// ----------------------------------------------------
function generateRadarSVG(data) {
    const size = 160;
    const center = size / 2;
    const radius = 60;
    const count = data.length;
    
    if (count < 3) return "";

    // Calculate grid polygons
    let grids = "";
    const levels = [0.2, 0.4, 0.6, 0.8, 1.0];
    
    levels.forEach(level => {
        let points = [];
        for(let i=0; i<count; i++) {
            const angle = (i * 2 * Math.PI / count) - Math.PI / 2;
            const x = center + radius * level * Math.cos(angle);
            const y = center + radius * level * Math.sin(angle);
            points.push(`${x},${y}`);
        }
        grids += `<polygon points="${points.join(" ")}" fill="none" stroke="#e2e8f0" stroke-width="0.5" />`;
    });

    // Draw axis lines
    let axes = "";
    for(let i=0; i<count; i++) {
        const angle = (i * 2 * Math.PI / count) - Math.PI / 2;
        const x = center + radius * Math.cos(angle);
        const y = center + radius * Math.sin(angle);
        axes += `<line x1="${center}" y1="${center}" x2="${x}" y2="${y}" stroke="#cbd5e1" stroke-width="0.5" />`;
    }

    // Draw labels
    let labels = "";
    for(let i=0; i<count; i++) {
        const angle = (i * 2 * Math.PI / count) - Math.PI / 2;
        // Move labels slightly outwards
        const labelRadius = radius + 12;
        const x = center + labelRadius * Math.cos(angle);
        const y = center + labelRadius * Math.sin(angle);
        
        let textAnchor = "middle";
        if(Math.cos(angle) > 0.1) textAnchor = "start";
        else if(Math.cos(angle) < -0.1) textAnchor = "end";

        labels += `
            <text x="${x}" y="${y+3}" font-size="7" font-weight="600" fill="#475569" text-anchor="${textAnchor}">
                ${escapeText(data[i].label)} (${clampSkillLevel(data[i].val)})
            </text>
        `;
    }

    // Draw value polygon
    let valPoints = [];
    for(let i=0; i<count; i++) {
        const angle = (i * 2 * Math.PI / count) - Math.PI / 2;
        const normalizedVal = clampSkillLevel(data[i].val) / 10;
        const x = center + radius * normalizedVal * Math.cos(angle);
        const y = center + radius * normalizedVal * Math.sin(angle);
        valPoints.push(`${x},${y}`);
    }
    const valPoly = `
        <polygon points="${valPoints.join(" ")}" fill="var(--secondary-cv)" fill-opacity="0.3" stroke="var(--primary-cv)" stroke-width="1.5" />
        ${valPoints.map(p => {
            const coords = p.split(",");
            return `<circle cx="${coords[0]}" cy="${coords[1]}" r="3" fill="var(--primary-cv)" />`;
        }).join("")}
    `;

    return `
        <div class="cv-chart-container">
            <svg class="cv-radar-chart" viewBox="0 0 ${size} ${size}" width="160" height="160">
                ${grids}
                ${axes}
                ${valPoly}
                ${labels}
            </svg>
        </div>
    `;
}

function generateRadialProgressSVG(label, percent) {
    const size = 100;
    const r = 38;
    const circumference = 2 * Math.PI * r;
    const safePercent = clampExportNumber(percent, 0, 100, 0);
    const offset = circumference - (safePercent / 100) * circumference;

    return `
        <div class="cv-chart-container">
            <div class="cv-radial-chart-wrapper">
                <svg class="cv-radial-svg" viewBox="0 0 ${size} ${size}">
                    <circle class="cv-radial-bg" cx="50" cy="50" r="${r}"></circle>
                    <circle class="cv-radial-progress" cx="50" cy="50" r="${r}" 
                            stroke-dasharray="${circumference}" 
                            stroke-dashoffset="${offset}"></circle>
                </svg>
                <div class="cv-radial-text">
                    <span class="cv-radial-percentage">${safePercent}%</span>
                    <span class="cv-radial-label">${escapeText(label)}</span>
                </div>
            </div>
        </div>
    `;
}

// ----------------------------------------------------
// HTML Core Renderer for the preview canvas
// ----------------------------------------------------
function renderPreview() {
    try {
        const canvas = document.getElementById("paper-canvas");
        if (!canvas) return;
        const isAts = Boolean(state.design.atsMode);
        canvas.className = isAts ? "paper-canvas ats-friendly" : `paper-canvas ${state.design.template}`;
        updateAtsModeUI();
        renderAtsReadiness();

        // Apply layout preferences dynamically using a dedicated style element
        let cvStyle = document.getElementById("cv-dynamic-styles");
        if (!cvStyle) {
            cvStyle = document.createElement("style");
            cvStyle.id = "cv-dynamic-styles";
            document.head.appendChild(cvStyle);
        }
        
        cvStyle.innerHTML = `
            #paper-canvas {
                font-size: ${clampExportNumber(state.design.fontScale, 0.75, 1.4, 1) * 14}px !important;
                padding: ${isAts ? 0 : clampExportNumber(state.design.margins, 0, 30, DEFAULT_DESIGN_DATA.margins)}mm !important;
                font-family: '${safeFontFamily(state.design.font)}', sans-serif !important;
                --primary-cv: ${safeDesignColor(state.design.colors.primary, DEFAULT_DESIGN_DATA.colors.primary)};
                --secondary-cv: ${safeDesignColor(state.design.colors.secondary, DEFAULT_DESIGN_DATA.colors.secondary)};
                --sidebar-bg-cv: ${safeDesignColor(state.design.colors.sidebarBg, DEFAULT_DESIGN_DATA.colors.sidebarBg)};
                --text-cv-main: ${safeDesignColor(state.design.colors.textMain, DEFAULT_DESIGN_DATA.colors.textMain)};
            }
            #paper-canvas .cv-avatar-img {
                object-fit: ${state.design.avatarFit || 'cover'} !important;
                object-position: ${state.design.avatarX !== undefined ? state.design.avatarX : 50}% ${state.design.avatarY !== undefined ? state.design.avatarY : 50}% !important;
                width: 100%;
                height: 100%;
                transform: scale(${state.design.avatarZoom || 1.0}) !important;
                transform-origin: center center !important;
            }
            #paper-canvas .cv-job-dates {
                text-transform: capitalize !important;
            }
            #paper-canvas .cv-job-desc {
                margin-bottom: ${state.design.spacingScale * 0.4}rem;
            }
            #paper-canvas .cv-experience-item {
                margin-bottom: ${state.design.spacingScale * 1.2}rem;
            }
            #paper-canvas .cv-sidebar-col {
                gap: ${state.design.spacingScale * 1.5}rem;
                background-color: var(--sidebar-bg-cv);
            }
            #paper-canvas .cv-main-col {
                gap: ${state.design.spacingScale * 1.8}rem;
            }
            #paper-canvas .cv-info-list {
                gap: ${state.design.spacingScale * 0.6}rem;
            }
            #paper-canvas .cv-aptitude-list {
                gap: ${state.design.spacingScale * 0.5}rem;
            }
        `;

        // Pick Template layout compiler
        let htmlContent = "";
        if (isAts) {
            htmlContent = compileAtsLayout();
        } else if (state.design.template === "split-left" || state.design.template === "split-right") {
            htmlContent = compileSplitLayout();
        } else if (state.design.template === "modern-single") {
            htmlContent = compileSingleColLayout();
        } else if (state.design.template === "creative-grid") {
            htmlContent = compileCreativeGridLayout();
        }

        canvas.innerHTML = htmlContent;
    } catch (error) {
        console.error("Error rendering preview:", error);
        const canvas = document.getElementById("paper-canvas");
        if (canvas) {
            canvas.innerHTML = `
                <div style="padding: 2rem; color: #ef4444; background: #fee2e2; border: 2px dashed #f87171; border-radius: 12px; margin: 2rem; font-family: sans-serif; box-sizing: border-box; width: 100%; text-align: left;">
                    <h3 style="margin-bottom: 0.5rem; display: flex; align-items: center; gap: 0.5rem; font-size: 1.1rem; font-weight: 700; color: #b91c1c;">
                        <i class="fa-solid fa-triangle-exclamation"></i> Error al Renderizar la Vista Previa
                    </h3>
                    <p style="font-size: 0.85rem; margin-bottom: 1rem; color: #7f1d1d; line-height: 1.4;">
                        Ocurrió un error al cargar la vista previa. Esto suele ocurrir si hay datos antiguos incompatibles guardados en la memoria de tu navegador.
                    </p>
                    <button class="btn btn-primary btn-sm" onclick="resetStateToDefault()" style="background:#ef4444; border:none; color:white; padding:0.5rem 1rem; border-radius:6px; cursor:pointer; font-weight:600;">
                        Restablecer Plantilla por Defecto
                    </button>
                    <pre style="margin-top: 1rem; font-size: 0.7rem; background: rgba(0,0,0,0.05); padding: 0.5rem; border-radius: 6px; overflow-x: auto; color: #991b1b; white-space: pre-wrap; font-family: monospace;">${error.message}\n${error.stack}</pre>
                </div>
            `;
        }
    }
}

// ----------------------------------------------------
// Section HTML generators (Reusable across layouts)
// ----------------------------------------------------
function getAvatarHTML(shape = "circle") {
    if (!state.design.togglePhoto || !state.cv.personal.avatar) return "";
    return `
        <div class="cv-avatar-container ${shape}">
            <img class="cv-avatar-img" src="${escapeAttribute(state.cv.personal.avatar)}" alt="${escapeAttribute(state.cv.personal.name)}" decoding="sync" loading="eager" draggable="false">
        </div>
    `;
}

function escapeAttribute(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function clampSkillLevel(value) {
    const level = Number.parseInt(value, 10);
    if (!Number.isFinite(level)) return 5;
    return Math.min(10, Math.max(1, level));
}

function escapeText(value, fallback = "") {
    return escapeHtml(value || fallback);
}

function safeUrl(value) {
    const url = String(value || "").trim();
    if (!url) return "";
    try {
        const parsed = new URL(url, window.location.origin);
        if (!["http:", "https:", "mailto:"].includes(parsed.protocol)) return "";
        return parsed.href;
    } catch {
        return "";
    }
}

function safeDesignColor(value, fallback) {
    return /^#[0-9a-f]{6}$/i.test(String(value || "")) ? value : fallback;
}

function safeFontFamily(value) {
    const allowed = new Set(["Outfit", "Inter", "Playfair Display", "Montserrat", "Lora"]);
    return allowed.has(value) ? value : DEFAULT_DESIGN_DATA.font;
}

function getHeaderGroupHTML() {
    return `
        <div class="cv-header-group">
            <h2 class="cv-name" contenteditable="true" data-path="cv.personal.name">${escapeText(state.cv.personal.name)}</h2>
            <div class="cv-role" contenteditable="true" data-path="cv.personal.role">${escapeText(state.cv.personal.role)}</div>
        </div>
    `;
}

function getPersonalInfoHTML() {
    return `
        <div class="cv-section-block">
            <h3 class="cv-section-title div-${state.design.divider}"><i class="fa-solid fa-address-book"></i> Contacto</h3>
            <ul class="cv-info-list">
                ${state.cv.personal.phone ? `<li class="cv-info-item"><i class="fa-solid fa-phone"></i><span contenteditable="true" data-path="cv.personal.phone">${escapeText(state.cv.personal.phone)}</span></li>` : ""}
                ${state.cv.personal.email ? `<li class="cv-info-item"><i class="fa-solid fa-envelope"></i><span contenteditable="true" data-path="cv.personal.email">${escapeText(state.cv.personal.email)}</span></li>` : ""}
                ${state.cv.personal.address ? `<li class="cv-info-item"><i class="fa-solid fa-location-dot"></i><span contenteditable="true" data-path="cv.personal.address">${escapeText(state.cv.personal.address)}</span></li>` : ""}
                ${state.cv.personal.website ? `<li class="cv-info-item"><i class="fa-solid fa-globe"></i><span contenteditable="true" data-path="cv.personal.website">${escapeText(state.cv.personal.website)}</span></li>` : ""}
                ${state.cv.personal.instagram ? `<li class="cv-info-item"><i class="fa-brands fa-instagram"></i><span contenteditable="true" data-path="cv.personal.instagram">${escapeText(state.cv.personal.instagram)}</span></li>` : ""}
            </ul>
        </div>
    `;
}

function getProfileHTML() {
    if (!state.cv.profile) return "";
    return `
        <div class="cv-section-block">
            <h3 class="cv-section-title div-${state.design.divider}"><i class="fa-solid fa-user-tie"></i> Perfil</h3>
            <p class="cv-job-desc" contenteditable="true" data-path="cv.profile" style="text-align: justify;">${escapeText(state.cv.profile)}</p>
        </div>
    `;
}

function getExperienceHTML() {
    if (!state.cv.experience.length) return "";
    
    let itemsHTML = state.cv.experience.map((item, index) => `
        <div class="cv-experience-item">
            <div class="cv-experience-header">
                <div>
                    <span class="cv-job-title" contenteditable="true" data-path="cv.experience.${index}.jobTitle">${escapeText(item.jobTitle, 'Puesto')}</span>
                    <span style="color:#64748b; font-weight:500;"> | </span>
                    <span class="cv-job-meta" contenteditable="true" data-path="cv.experience.${index}.company">${escapeText(item.company, 'Empresa')}</span>
                    <span class="cv-job-meta" style="font-weight:400;" contenteditable="true" data-path="cv.experience.${index}.location">, ${escapeText(item.location)}</span>
                </div>
                <span class="cv-job-dates" contenteditable="true" data-path="cv.experience.${index}.dates">${escapeText(item.dates, 'Fechas')}</span>
            </div>
            <p class="cv-job-desc" contenteditable="true" data-path="cv.experience.${index}.description">${escapeText(item.description, 'Descripción del puesto...')}</p>
        </div>
    `).join("");

    return `
        <div class="cv-section-block">
            <h3 class="cv-section-title div-${state.design.divider}"><i class="fa-solid fa-briefcase"></i> Experiencia</h3>
            ${itemsHTML}
        </div>
    `;
}

function getEducationHTML() {
    if (!state.cv.education.length) return "";
    
    let itemsHTML = state.cv.education.map((item, index) => `
        <div class="cv-education-item">
            <div class="cv-experience-header">
                <div>
                    <span class="cv-job-title" contenteditable="true" data-path="cv.education.${index}.degree">${escapeText(item.degree, 'Formación')}</span>
                    <span style="color:#64748b; font-weight:500;"> | </span>
                    <span class="cv-job-meta" contenteditable="true" data-path="cv.education.${index}.institution">${escapeText(item.institution, 'Institución')}</span>
                    <span class="cv-job-meta" style="font-weight:400;" contenteditable="true" data-path="cv.education.${index}.location">, ${escapeText(item.location)}</span>
                </div>
                <span class="cv-job-dates" contenteditable="true" data-path="cv.education.${index}.dates">${escapeText(item.dates, 'Fechas')}</span>
            </div>
            <p class="cv-job-desc" contenteditable="true" data-path="cv.education.${index}.description">${escapeText(item.description, 'Descripción de la formación...')}</p>
        </div>
    `).join("");

    return `
        <div class="cv-section-block">
            <h3 class="cv-section-title div-${state.design.divider}"><i class="fa-solid fa-graduation-cap"></i> Formación</h3>
            ${itemsHTML}
        </div>
    `;
}

function getSkillsHTML() {
    if (!state.cv.skills.length) return "";

    let itemsHTML = state.cv.skills.map((item, index) => {
        let visualHTML = "";
        
        if (state.design.toggleSkillsRating) {
            // Option 1: Graphic Progress bar
            visualHTML = `
                <div class="cv-skill-track">
                    <div class="cv-skill-bar" style="width: ${clampSkillLevel(item.level) * 10}%"></div>
                </div>
            `;
        } else {
            // Option 2: Graphic Dots (like Canva)
            let dots = "";
            for(let i=1; i<=10; i++) {
                dots += `<span class="cv-skill-dot ${i <= clampSkillLevel(item.level) ? 'active' : ''}"></span>`;
            }
            visualHTML = `<div class="cv-skill-dots">${dots}</div>`;
        }

        return `
            <div class="cv-skill-item">
                <div class="cv-skill-header">
                    <span contenteditable="true" data-path="cv.skills.${index}.name">${escapeText(item.name, 'Habilidad')}</span>
                    ${state.design.toggleSkillsRating ? `<span>${clampSkillLevel(item.level)}/10</span>` : ""}
                </div>
                ${visualHTML}
            </div>
        `;
    }).join("");

    return `
        <div class="cv-section-block">
            <h3 class="cv-section-title div-${state.design.divider}"><i class="fa-solid fa-screwdriver-wrench"></i> Competencias</h3>
            ${itemsHTML}
        </div>
    `;
}

function getAptitudesHTML() {
    if (!state.cv.aptitudes.length) return "";

    const bulletIcon = state.design.toggleAptitudeBullets ? `<i class="fa-solid fa-check"></i>` : "";
    let itemsHTML = state.cv.aptitudes.map((item, index) => `
        <li class="cv-aptitude-item">
            ${bulletIcon}
            <span contenteditable="true" data-path="cv.aptitudes.${index}.text">${escapeText(item.text, 'Aptitud')}</span>
        </li>
    `).join("");

    return `
        <div class="cv-section-block">
            <h3 class="cv-section-title div-${state.design.divider}"><i class="fa-solid fa-heart"></i> Aptitudes</h3>
            <ul class="cv-aptitude-list">
                ${itemsHTML}
            </ul>
        </div>
    `;
}

function getPortfolioHTML() {
    const portfolioUrl = safeUrl(state.cv.personal.portfolioUrl);
    if (!portfolioUrl) return "";
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&margin=0&data=${encodeURIComponent(portfolioUrl)}`;
    return `
        <div class="cv-section-block">
            <h3 class="cv-section-title div-${state.design.divider}"><i class="fa-solid fa-link"></i> Portfolio</h3>
            <div style="text-align: center; margin-top: 1rem;">
                <a href="${escapeAttribute(portfolioUrl)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; cursor: pointer;">
                    <img src="${qrUrl}" alt="QR Portfolio" style="width: 110px; height: 110px; border-radius: 8px; border: 2px solid #e2e8f0; padding: 6px; background: white;" crossorigin="anonymous">
                </a>
                <p style="font-size: 0.72rem; color: var(--text-cv-main, #334155); margin-top: 8px; word-break: break-all; font-weight: 500;">
                    <a href="${escapeAttribute(portfolioUrl)}" target="_blank" rel="noopener noreferrer" style="color: inherit; text-decoration: none;">${escapeText(portfolioUrl)}</a>
                </p>
            </div>
        </div>
    `;
}

// Generate Graphics section based on configurations
function getGraphicsHTML() {
    if (state.design.chartType === "none") return "";
    
    let chartHTML = "";
    if (state.design.chartType === "radar") {
        chartHTML = generateRadarSVG(state.design.radarData);
    } else if (state.design.chartType === "radial-progress") {
        chartHTML = generateRadialProgressSVG(state.design.radialData.label, state.design.radialData.percent);
    }

    return `
        <div class="cv-section-block">
            <h3 class="cv-section-title div-${state.design.divider}"><i class="fa-solid fa-chart-pie"></i> Indicadores</h3>
            ${chartHTML}
        </div>
    `;
}

// Wave background overlay helper
function getHeaderWaveHTML() {
    if (!state.design.toggleHeaderWave) return "";
    return `
        <svg class="header-wave-svg" viewBox="0 0 1440 74" preserveAspectRatio="none">
            <path d="M0,32L120,42.7C240,53,480,75,720,74.7C960,75,1200,53,1320,42.7L1440,32L1440,74L1320,74C1200,74,960,74,720,74C480,74,240,74,120,74L0,74Z"></path>
        </svg>
    `;
}

function getAtsReadinessChecks() {
    const cv = state.cv;
    const personal = cv.personal || {};
    const experiences = Array.isArray(cv.experience) ? cv.experience : [];
    const skills = Array.isArray(cv.skills) ? cv.skills : [];
    const profileLength = String(cv.profile || "").trim().length;
    const hasCompleteExperienceHeaders = experiences.length > 0 && experiences.every(item =>
        String(item.jobTitle || "").trim()
        && String(item.company || "").trim()
        && String(item.dates || "").trim());
    const hasUsefulExperienceDescriptions = experiences.length > 0 && experiences.every(item =>
        String(item.description || "").trim().length >= 40);

    return [
        { ok: Boolean(String(personal.name || "").trim()), label: "Nombre y apellidos visibles" },
        { ok: Boolean(String(personal.role || "").trim()), label: "Título profesional definido" },
        { ok: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(personal.email || "").trim()), label: "Correo electrónico reconocible" },
        { ok: Boolean(String(personal.phone || personal.address || "").trim()), label: "Teléfono o ubicación disponibles" },
        { ok: profileLength >= 60, label: "Perfil profesional con suficiente contexto" },
        { ok: hasCompleteExperienceHeaders, label: "Puesto, empresa y fechas en cada experiencia" },
        { ok: hasUsefulExperienceDescriptions, label: "Experiencias descritas con contenido útil" },
        { ok: skills.filter(item => String(item.name || "").trim()).length >= 3, label: "Al menos tres competencias explícitas" }
    ];
}

function renderAtsReadiness() {
    const panel = document.getElementById("ats-readiness-panel");
    const summary = document.getElementById("ats-readiness-summary");
    if (!panel || !summary) return;

    const checks = getAtsReadinessChecks();
    const passed = checks.filter(check => check.ok).length;
    const wordCount = [
        state.cv.profile,
        ...state.cv.experience.map(item => `${item.jobTitle || ""} ${item.company || ""} ${item.description || ""}`),
        ...state.cv.education.map(item => `${item.degree || ""} ${item.institution || ""} ${item.description || ""}`),
        ...state.cv.skills.map(item => item.name || "")
    ].join(" ").trim().split(/\s+/).filter(Boolean).length;

    summary.textContent = `Comprobaciones ATS: ${passed}/${checks.length}`;
    panel.innerHTML = `
        <p class="ats-inspector-note">Comprobaciones de estructura y contenido; no son una puntuación ni garantizan superar un proceso.</p>
        <p class="ats-word-count"><strong>${wordCount}</strong> palabras de contenido profesional</p>
        <ul class="ats-check-list">
            ${checks.map(check => `
                <li class="${check.ok ? "is-ready" : "needs-work"}">
                    <span aria-hidden="true">${check.ok ? "✓" : "!"}</span>
                    ${escapeText(check.label)}
                </li>
            `).join("")}
        </ul>
    `;
}

function getAtsContactHTML() {
    const personal = state.cv.personal;
    const items = [
        ["Teléfono", personal.phone, "cv.personal.phone"],
        ["Correo", personal.email, "cv.personal.email"],
        ["Ubicación", personal.address, "cv.personal.address"],
        ["Web", personal.website, "cv.personal.website"],
        ["Portfolio", personal.portfolioUrl, "cv.personal.portfolioUrl"],
        ["Instagram", personal.instagram, "cv.personal.instagram"]
    ].filter(([, value]) => String(value || "").trim());

    return items.map(([label, value, path]) => `
        <span><strong>${label}:</strong> <span contenteditable="true" data-path="${path}">${escapeText(value)}</span></span>
    `).join("");
}

function compileAtsLayout() {
    const experienceItems = state.cv.experience.map((item, index) => `
        <section class="ats-entry cv-experience-item">
            <h3 contenteditable="true" data-path="cv.experience.${index}.jobTitle">${escapeText(item.jobTitle, "Puesto")}</h3>
            <p class="ats-entry-meta">
                <span contenteditable="true" data-path="cv.experience.${index}.company">${escapeText(item.company, "Empresa")}</span>
                ${item.location ? ` · <span contenteditable="true" data-path="cv.experience.${index}.location">${escapeText(item.location)}</span>` : ""}
                ${item.dates ? ` · <span contenteditable="true" data-path="cv.experience.${index}.dates">${escapeText(item.dates)}</span>` : ""}
            </p>
            <p contenteditable="true" data-path="cv.experience.${index}.description">${escapeText(item.description)}</p>
        </section>
    `).join("");
    const educationItems = state.cv.education.map((item, index) => `
        <section class="ats-entry cv-education-item">
            <h3 contenteditable="true" data-path="cv.education.${index}.degree">${escapeText(item.degree, "Formación")}</h3>
            <p class="ats-entry-meta">
                <span contenteditable="true" data-path="cv.education.${index}.institution">${escapeText(item.institution, "Institución")}</span>
                ${item.location ? ` · <span contenteditable="true" data-path="cv.education.${index}.location">${escapeText(item.location)}</span>` : ""}
                ${item.dates ? ` · <span contenteditable="true" data-path="cv.education.${index}.dates">${escapeText(item.dates)}</span>` : ""}
            </p>
            ${item.description ? `<p contenteditable="true" data-path="cv.education.${index}.description">${escapeText(item.description)}</p>` : ""}
        </section>
    `).join("");
    const skillItems = state.cv.skills.map((item, index) => `
        <li contenteditable="true" data-path="cv.skills.${index}.name">${escapeText(item.name, "Competencia")}</li>
    `).join("");
    const aptitudeItems = state.cv.aptitudes.map((item, index) => `
        <li contenteditable="true" data-path="cv.aptitudes.${index}.text">${escapeText(item.text, "Aptitud")}</li>
    `).join("");

    return `
        <article class="ats-document" aria-label="Currículum ATS Friendly">
            <header class="ats-header">
                ${state.design.togglePhoto && state.cv.personal.avatar ? `
                    <div class="cv-avatar-container ats-photo-frame">
                        <img class="cv-avatar-img" src="${escapeAttribute(state.cv.personal.avatar)}" alt="${escapeAttribute(state.cv.personal.name)}" decoding="sync" loading="eager" draggable="false">
                    </div>
                ` : ""}
                <h1 contenteditable="true" data-path="cv.personal.name">${escapeText(state.cv.personal.name)}</h1>
                <p class="ats-role" contenteditable="true" data-path="cv.personal.role">${escapeText(state.cv.personal.role)}</p>
                <address class="ats-contact">${getAtsContactHTML()}</address>
            </header>
            ${state.cv.profile ? `<section class="ats-section"><h2>Perfil profesional</h2><p contenteditable="true" data-path="cv.profile">${escapeText(state.cv.profile)}</p></section>` : ""}
            ${experienceItems ? `<section class="ats-section"><h2>Experiencia laboral</h2>${experienceItems}</section>` : ""}
            ${educationItems ? `<section class="ats-section"><h2>Formación</h2>${educationItems}</section>` : ""}
            ${skillItems ? `<section class="ats-section"><h2>Competencias</h2><ul class="ats-keyword-list">${skillItems}</ul></section>` : ""}
            ${aptitudeItems ? `<section class="ats-section"><h2>Aptitudes</h2><ul>${aptitudeItems}</ul></section>` : ""}
        </article>
    `;
}

// ----------------------------------------------------
// Templates Compilers
// ----------------------------------------------------

// 1. Two-Columns layout (Sidebar Left / Sidebar Right)
function compileSplitLayout() {
    const leftColumnHTML = `
        <div class="cv-sidebar-col">
            ${getAvatarHTML(state.design.avatarShape)}
            ${getHeaderGroupHTML()}
            ${getPersonalInfoHTML()}
            ${getAptitudesHTML()}
            ${getPortfolioHTML()}
            ${getGraphicsHTML()}
        </div>
    `;
    
    const rightColumnHTML = `
        <div class="cv-main-col">
            ${getProfileHTML()}
            ${getExperienceHTML()}
            ${getEducationHTML()}
            ${getSkillsHTML()}
        </div>
    `;

    return `
        <div class="cv-split-container">
            ${leftColumnHTML}
            ${rightColumnHTML}
        </div>
    `;
}

// 2. Classic Single Column layout
function compileSingleColLayout() {
    return `
        <div class="cv-single-container">
            <header class="cv-single-header">
                <div class="cv-single-header-left" style="text-align: left;">
                    <h2 class="cv-name" style="font-size: 1.8rem;" contenteditable="true" data-path="cv.personal.name">${escapeText(state.cv.personal.name)}</h2>
                    <div class="cv-role" style="font-size: 0.95rem; margin-top: 0.2rem;" contenteditable="true" data-path="cv.personal.role">${escapeText(state.cv.personal.role)}</div>
                </div>
                ${state.design.togglePhoto && state.cv.personal.avatar ? `
                    <div class="cv-single-header-right">
                        <div class="cv-avatar-container ${state.design.avatarShape}" style="width:90px; height:90px; margin: 0;">
                            <img class="cv-avatar-img" src="${escapeAttribute(state.cv.personal.avatar)}" alt="${escapeAttribute(state.cv.personal.name)}" decoding="sync" loading="eager" draggable="false">
                        </div>
                    </div>
                ` : ""}
            </header>

            <div class="cv-single-grid">
                <div style="display: grid; grid-template-columns: 65% 35%; gap: 1.5rem;">
                    <div>
                        ${getProfileHTML()}
                    </div>
                    <div>
                        <h3 class="cv-section-title div-${state.design.divider}"><i class="fa-solid fa-address-book"></i> Datos de Contacto</h3>
                        <ul class="cv-info-list" style="font-size: 0.76rem;">
                            ${state.cv.personal.phone ? `<li><i class="fa-solid fa-phone" style="color:var(--secondary-cv);"></i> <span contenteditable="true" data-path="cv.personal.phone">${escapeText(state.cv.personal.phone)}</span></li>` : ""}
                            ${state.cv.personal.email ? `<li><i class="fa-solid fa-envelope" style="color:var(--secondary-cv);"></i> <span contenteditable="true" data-path="cv.personal.email">${escapeText(state.cv.personal.email)}</span></li>` : ""}
                            ${state.cv.personal.address ? `<li><i class="fa-solid fa-location-dot" style="color:var(--secondary-cv);"></i> <span contenteditable="true" data-path="cv.personal.address">${escapeText(state.cv.personal.address)}</span></li>` : ""}
                            ${state.cv.personal.website ? `<li><i class="fa-solid fa-globe" style="color:var(--secondary-cv);"></i> <span contenteditable="true" data-path="cv.personal.website">${escapeText(state.cv.personal.website)}</span></li>` : ""}
                        </ul>
                    </div>
                </div>

                <div style="display: grid; grid-template-columns: 65% 35%; gap: 1.5rem;">
                    <div style="display: flex; flex-direction: column; gap: 1.5rem;">
                        ${getExperienceHTML()}
                        ${getEducationHTML()}
                    </div>
                    <div style="display: flex; flex-direction: column; gap: 1.5rem;">
                        ${getSkillsHTML()}
                        ${getAptitudesHTML()}
                        ${getPortfolioHTML()}
                        ${getGraphicsHTML()}
                    </div>
                </div>
            </div>
        </div>
    `;
}

// 3. Creative Grid Layout (Colored Banner header)
function compileCreativeGridLayout() {
    return `
        <div class="cv-creative-container">
            <header class="cv-creative-header">
                <div style="display: flex; align-items: center; justify-content: space-between; position: relative; z-index: 2;">
                    <div style="text-align: left;">
                        <h2 class="cv-name" style="font-size: 1.8rem;" contenteditable="true" data-path="cv.personal.name">${escapeText(state.cv.personal.name)}</h2>
                        <div class="cv-role" style="font-size: 0.92rem; font-weight: 500;" contenteditable="true" data-path="cv.personal.role">${escapeText(state.cv.personal.role)}</div>
                    </div>
                    ${state.design.togglePhoto && state.cv.personal.avatar ? `
                        <div class="cv-avatar-container ${state.design.avatarShape}" style="width: 100px; height: 100px; margin: 0; border-color: rgba(255,255,255,0.2);">
                            <img class="cv-avatar-img" src="${escapeAttribute(state.cv.personal.avatar)}" alt="${escapeAttribute(state.cv.personal.name)}" decoding="sync" loading="eager" draggable="false">
                        </div>
                    ` : ""}
                </div>
                ${getHeaderWaveHTML()}
            </header>

            <div class="cv-creative-grid">
                <div class="cv-creative-col1">
                    ${getPersonalInfoHTML()}
                    ${getAptitudesHTML()}
                    ${getPortfolioHTML()}
                    ${getGraphicsHTML()}
                </div>
                <div class="cv-creative-col2">
                    ${getProfileHTML()}
                    ${getExperienceHTML()}
                    ${getEducationHTML()}
                    ${getSkillsHTML()}
                </div>
            </div>
        </div>
    `;
}
