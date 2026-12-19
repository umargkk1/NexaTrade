// NexaTrade frontend configuration.
// Supabase Publishable Keys are intended for browser use. Never put a service_role/secret key here.
const SUPABASE_URL = "https://piexdbbrmmhgpjovjfvr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Nm6LeSEMzgMjoODGz7AucA_TGEQ0_DI";

const modal = document.getElementById("modal");
const title = document.getElementById("modal-title");
const copy = document.getElementById("modal-copy");
const form = document.getElementById("demo-form");
const message = document.getElementById("form-message");
const submitButton = form.querySelector('button[type="submit"]');
const fullNameLabel = document.getElementById("full-name-label");
const fullNameInput = document.getElementById("full-name");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
let mode = "signup";
let supabaseClient = null;

document.getElementById("year").textContent = new Date().getFullYear();

function showMessage(text, kind = "info") {
  message.textContent = text;
  message.dataset.kind = kind;
}

function setMode(nextMode) {
  mode = nextMode;
  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";
  title.textContent = isSignup ? "Create your account" : isForgot ? "Reset your password" : "Welcome back";
  copy.textContent = isSignup
    ? "Create your NexaTrade member account. Email confirmation may be required."
    : isForgot
      ? "Enter your account email and we will send a password reset link."
      : "Log in to your NexaTrade account.";
  fullNameLabel.hidden = !isSignup;
  fullNameInput.required = isSignup;
  passwordInput.hidden = isForgot;
  passwordInput.required = !isForgot;
  submitButton.textContent = isSignup ? "Create account" : isForgot ? "Send reset link" : "Log in";
  document.getElementById("switch-mode").textContent = isSignup ? "Already have an account? Log in" : "Need an account? Sign up";
  document.getElementById("forgot-password").hidden = isSignup || isForgot;
  showMessage("", "info");
}

function openModal(nextMode) {
  setMode(nextMode);
  modal.hidden = false;
  if (nextMode === "signup") fullNameInput.focus();
  else emailInput.focus();
}

document.querySelectorAll("[data-open]").forEach(button => {
  button.addEventListener("click", () => openModal(button.dataset.open));
});
document.getElementById("close").addEventListener("click", () => modal.hidden = true);
modal.addEventListener("click", event => { if (event.target === modal) modal.hidden = true; });
document.getElementById("switch-mode").addEventListener("click", () => setMode(mode === "signup" ? "login" : "signup"));
document.getElementById("forgot-password").addEventListener("click", () => setMode("forgot"));

async function initializeSupabase() {
  if (!window.supabase || !window.supabase.createClient) {
    showMessage("The authentication library could not load. Check your internet connection and reload the page.", "error");
    return;
  }
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session?.user) showSignedIn(session.user);
  supabaseClient.auth.onAuthStateChange((event, newSession) => {
    if (newSession?.user) showSignedIn(newSession.user);
    else if (event === "SIGNED_OUT") showDashboardView(false);
  });
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function formatDate(value) {
  if (!value) return "Date not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date not provided" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function formatNaira(value) {
  return Number(value || 0).toLocaleString("en-NG", { style: "currency", currency: "NGN" });
}

function showDashboardView(isSignedIn) {
  document.getElementById("member-dashboard").hidden = !isSignedIn;
  document.getElementById("admin-dashboard").hidden = true;
  document.querySelectorAll("main > section:not(#member-dashboard):not(#admin-dashboard)").forEach(section => section.hidden = isSignedIn);
  document.getElementById("login-nav").hidden = isSignedIn;
  document.getElementById("signup-nav").hidden = isSignedIn;
  document.getElementById("logout-nav").hidden = !isSignedIn;
}

async function loadMemberDashboard(user) {
  const dashboardMessage = document.getElementById("dashboard-message");
  const displayName = user.user_metadata?.full_name || user.email || "Member";
  document.getElementById("member-name").textContent = displayName;
  document.getElementById("member-role").textContent = "Member";
  dashboardMessage.textContent = "Loading your account information…";

  const [profileResult, batchesResult, reportsResult] = await Promise.all([
    supabaseClient.from("profiles").select("full_name, phone, role, created_at").eq("id", user.id).maybeSingle(),
    supabaseClient.from("trade_batches").select("id, title, description, status, created_at").eq("status", "published").order("created_at", { ascending: false }),
    supabaseClient.from("weekly_reports").select("id, week_start, week_end, total_sales, total_costs, net_result, created_at").eq("status", "published").order("week_start", { ascending: false })
  ]);

  const profile = profileResult.data;
  const isAdmin = profile?.role === "admin";
  document.getElementById("member-name").textContent = profile?.full_name || displayName;
  document.getElementById("member-role").textContent = isAdmin ? "Administrator" : "Member";
  document.getElementById("admin-dashboard").hidden = !isAdmin;
  if (isAdmin) await loadAdminDashboard();

  const batches = batchesResult.data || [];
  document.getElementById("batch-count").textContent = batchesResult.error ? "—" : String(batches.length);
  document.getElementById("batches-list").innerHTML = batchesResult.error
    ? '<p class="dash-empty">Trade batches could not be loaded. Please refresh later.</p>'
    : batches.length
      ? batches.map(batch => `<article class="dash-list-item"><strong>${escapeHTML(batch.title || "Untitled batch")}</strong><p>${escapeHTML(batch.description || "No description provided.")}</p><small>Published · ${formatDate(batch.created_at)}</small></article>`).join("")
      : '<p class="dash-empty">There are no published trade batches yet.</p>';

  const reports = reportsResult.data || [];
  document.getElementById("report-count").textContent = reportsResult.error ? "—" : String(reports.length);
  document.getElementById("reports-list").innerHTML = reportsResult.error
    ? '<p class="dash-empty">Weekly reports could not be loaded. Please refresh later.</p>'
    : reports.length
      ? reports.map(report => `<article class="dash-list-item"><strong>${formatDate(report.week_start)} – ${formatDate(report.week_end)}</strong><p>Net result: ${Number(report.net_result || 0).toLocaleString("en-NG", { style: "currency", currency: "NGN" })}</p><small>Published report</small></article>`).join("")
      : '<p class="dash-empty">No weekly reports have been published yet.</p>';

  const errors = [profileResult.error, batchesResult.error, reportsResult.error].filter(Boolean);
  dashboardMessage.textContent = errors.length
    ? "Some account information could not be loaded. Check the database access policies, then refresh."
    : "Your account is connected. Only published trading information is shown here.";
}

function setAdminMessage(text, kind = "info") {
  const el = document.getElementById("admin-message");
  el.textContent = text;
  el.className = `dashboard-message ${kind === "error" ? "admin-message-error" : kind === "success" ? "admin-message-success" : ""}`;
}

async function loadAdminDashboard() {
  setAdminMessage("Loading management records…");
  const [batchesResult, reportsResult, financesResult] = await Promise.all([
    supabaseClient.from("trade_batches").select("id, title, status, created_at").order("created_at", { ascending: false }),
    supabaseClient.from("weekly_reports").select("id, week_start, week_end, total_sales, total_costs, net_result, status").order("week_start", { ascending: false }),
    supabaseClient.from("trade_batch_finances").select("batch_id, trading_capital")
  ]);
  const batchList = document.getElementById("admin-batches-list");
  const reportList = document.getElementById("admin-reports-list");
  const capitalByBatch = new Map((financesResult.data || []).map(item => [item.batch_id, item.trading_capital]));
  batchList.innerHTML = batchesResult.error ? '<p class="dash-empty">Could not load batches. Check admin database permissions.</p>' : (batchesResult.data || []).length ? batchesResult.data.map(item => {
    const capital = capitalByBatch.get(item.id);
    const capitalText = capital === undefined ? "Capital not entered" : `Trading capital: ${formatNaira(capital)}`;
    return `<div class="admin-record"><div><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.status)} · ${formatDate(item.created_at)}</small><small>${escapeHTML(capitalText)}</small></div><div class="admin-record-actions">${item.status !== "published" ? `<button class="publish" data-publish-batch="${escapeHTML(item.id)}">Publish</button>` : '<small>Visible to members</small>'}</div></div>`;
  }).join("") : '<p class="dash-empty">No batches created yet.</p>';
  reportList.innerHTML = reportsResult.error ? '<p class="dash-empty">Could not load reports. Check admin database permissions.</p>' : (reportsResult.data || []).length ? reportsResult.data.map(item => `<div class="admin-record"><div><strong>${formatDate(item.week_start)} – ${formatDate(item.week_end)}</strong><small>${escapeHTML(item.status)} · Net: ${Number(item.net_result || 0).toLocaleString("en-NG", { style: "currency", currency: "NGN" })}</small></div><div class="admin-record-actions">${item.status !== "published" ? `<button class="publish" data-publish-report="${escapeHTML(item.id)}">Publish</button>` : '<small>Visible to members</small>'}</div></div>`).join("") : '<p class="dash-empty">No weekly reports created yet.</p>';
  if (batchesResult.error || reportsResult.error || financesResult.error) setAdminMessage("Some records could not load. Confirm the trade_batch_finances table, authenticated grants, and admin RLS policy in Supabase.", "error");
  else setAdminMessage("Administrator access verified. Draft records remain hidden from members until published.", "success");
}

document.getElementById("batch-form").addEventListener("submit", async event => {
  event.preventDefault();
  const batchForm = event.currentTarget;
  const button = batchForm.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const capital = Number(document.getElementById("batch-capital").value);
    if (!Number.isFinite(capital) || capital < 0) throw new Error("Enter a valid non-negative trading capital amount.");
    const payload = { title: document.getElementById("batch-title").value.trim(), description: document.getElementById("batch-description").value.trim(), status: document.getElementById("batch-status").value };
    const { data: batch, error: batchError } = await supabaseClient.from("trade_batches").insert(payload).select("id").single();
    if (batchError) throw batchError;
    const { error: financeError } = await supabaseClient.from("trade_batch_finances").insert({ batch_id: batch.id, trading_capital: capital });
    if (financeError) {
      await loadAdminDashboard();
      throw new Error("The trading batch was created, but its capital could not be saved. Check the finance table and admin RLS policy before retrying.");
    }
    batchForm.reset();
    await loadAdminDashboard();
    setAdminMessage("Trading batch and admin-only trading capital saved.", "success");
  } catch (error) { setAdminMessage(error.message || "Could not create batch.", "error"); }
  finally { button.disabled = false; }
});

document.getElementById("report-form").addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const weekStart = document.getElementById("report-start").value;
    const weekEnd = document.getElementById("report-end").value;
    const sales = Number(document.getElementById("report-sales").value);
    const costs = Number(document.getElementById("report-costs").value);
    if (weekEnd < weekStart) throw new Error("Week end must be on or after week start.");
    if (!Number.isFinite(sales) || !Number.isFinite(costs) || sales < 0 || costs < 0) throw new Error("Enter valid non-negative sales and costs.");
    const payload = { week_start: weekStart, week_end: weekEnd, total_sales: sales, total_costs: costs, status: document.getElementById("report-status").value };
    const { error } = await supabaseClient.from("weekly_reports").insert(payload);
    if (error) throw error;
    event.currentTarget.reset();
    setAdminMessage("Weekly report saved. The database calculates the net result.", "success");
    await loadAdminDashboard();
  } catch (error) { setAdminMessage(error.message || "Could not save weekly report.", "error"); }
  finally { button.disabled = false; }
});

document.addEventListener("click", async event => {
  const batchButton = event.target.closest("[data-publish-batch]");
  const reportButton = event.target.closest("[data-publish-report]");
  const target = batchButton || reportButton;
  if (!target) return;
  target.disabled = true;
  try {
    const table = batchButton ? "trade_batches" : "weekly_reports";
    const id = batchButton ? batchButton.dataset.publishBatch : reportButton.dataset.publishReport;
    const { error } = await supabaseClient.from(table).update({ status: "published" }).eq("id", id);
    if (error) throw error;
    setAdminMessage("Record published and now visible to members.", "success");
    await loadAdminDashboard();
  } catch (error) { setAdminMessage(error.message || "Could not publish record.", "error"); target.disabled = false; }
});

document.getElementById("refresh-admin").addEventListener("click", () => loadAdminDashboard().catch(error => setAdminMessage(error.message, "error")));

function showSignedIn(user) {
  showDashboardView(true);
  modal.hidden = true;
  loadMemberDashboard(user).catch(error => {
    document.getElementById("dashboard-message").textContent = error?.message || "Could not load the dashboard.";
  });
}

async function signOut() {
  if (!supabaseClient) return;
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    document.getElementById("dashboard-message").textContent = error.message;
    return;
  }
  showDashboardView(false);
  showMessage("You have signed out.", "success");
}

document.getElementById("logout-nav").addEventListener("click", signOut);
document.getElementById("refresh-dashboard").addEventListener("click", async () => {
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (user) loadMemberDashboard(user).catch(error => document.getElementById("dashboard-message").textContent = error.message);
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!supabaseClient) {
    showMessage("Authentication is not ready. Please reload the page and try again.", "error");
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Please wait…";
  showMessage("Connecting securely to NexaTrade…");

  try {
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    let result;

    if (mode === "signup") {
      const fullName = fullNameInput.value.trim();
      result = await supabaseClient.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } }
      });
      if (result.error) throw result.error;
      if (result.data.session) {
        showMessage("Your account has been created and you are signed in. Your profile should be created automatically by the database signup trigger.", "success");
      } else {
        showMessage("Registration submitted. Check your email and confirm your address before logging in. Your profile is expected to be created by the database signup trigger after registration.", "success");
      }
      form.reset();
    } else if (mode === "login") {
      result = await supabaseClient.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      showMessage("Login successful. Opening your dashboard…", "success");
      showSignedIn(result.data.user);
    } else {
      result = await supabaseClient.auth.resetPasswordForEmail(email);
      if (result.error) throw result.error;
      showMessage("If an account exists for this email, a password reset link will be sent. Check your inbox.", "success");
    }
  } catch (error) {
    const safeMessage = error?.message || "Something went wrong. Please try again.";
    showMessage(safeMessage, "error");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = mode === "signup" ? "Create account" : mode === "forgot" ? "Send reset link" : "Log in";
  }
});

initializeSupabase().catch(error => showMessage(error?.message || "Could not initialize authentication.", "error"));

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
