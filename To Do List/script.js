// Element refs
const el = {
  title: document.getElementById("taskTitle"),
  notes: document.getElementById("taskNotes"),
  category: document.getElementById("taskCategory"),
  priority: document.getElementById("taskPriority"),
  due: document.getElementById("taskDue"),
  reminder: document.getElementById("taskReminder"),
  subtasks: document.getElementById("taskSubtasks"),
  addBtn: document.getElementById("addTaskBtn"),
  list: document.getElementById("taskList"),
  empty: document.getElementById("emptyState"),
  selectAll: document.getElementById("selectAll"),
  bulkComplete: document.getElementById("bulkComplete"),
  bulkDelete: document.getElementById("bulkDelete"),
  search: document.getElementById("searchInput"),
  filterStatus: document.getElementById("filterStatus"),
  filterCategory: document.getElementById("filterCategory"),
  filterPriority: document.getElementById("filterPriority"),
  sortOrder: document.getElementById("sortOrder"),
  themeToggle: document.getElementById("themeToggle"),
  importBtn: document.getElementById("importBtn"),
  exportBtn: document.getElementById("exportBtn"),
  importFile: document.getElementById("importFile"),
  authBtn: document.getElementById("authBtn"),
};

// App state
let tasks = [];
let manualOrder = [];

// Utilities
const uid = () => Math.random().toString(36).slice(2, 10);
const nowIso = () => new Date().toISOString();
const toDate = (v) => (v ? new Date(v) : null);
const isOverdue = (t) => t.due && !t.completedAt && new Date(t.due) < new Date();

// Theme
function loadTheme() {
  const theme = localStorage.getItem("theme") || "dark";
  document.documentElement.classList.toggle("light", theme === "light");
  el.themeToggle.textContent = theme === "light" ? "🌙" : "☀️";
}
function toggleTheme() {
  const isLight = document.documentElement.classList.toggle("light");
  localStorage.setItem("theme", isLight ? "light" : "dark");
  el.themeToggle.textContent = isLight ? "🌙" : "☀️";
}

// Storage
function save() {
  localStorage.setItem("tasks.v2", JSON.stringify({ tasks, manualOrder }));
}
function load() {
  const data = JSON.parse(localStorage.getItem("tasks.v2"));
  if (data && Array.isArray(data.tasks)) {
    tasks = data.tasks;
    manualOrder = data.manualOrder || tasks.map((t) => t.id);
  } else {
    // Migrate from legacy storage
    const legacy = JSON.parse(localStorage.getItem("tasks")) || [];
    tasks = legacy.map((t) => ({
      id: uid(),
      title: t.text,
      notes: "",
      category: "General",
      priority: "medium",
      due: null,
      reminder: null,
      subtasks: [],
      completedAt: t.completed ? nowIso() : null,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }));
    manualOrder = tasks.map((t) => t.id);
  }
}

// Rendering
function render() {
  const q = (el.search.value || "").toLowerCase();
  const status = el.filterStatus.value;
  const cat = el.filterCategory.value;
  const pri = el.filterPriority.value;
  const sort = el.sortOrder.value;

  // Build category options
  const categories = Array.from(new Set(["all", ...tasks.map((t) => t.category || "General")]));
  el.filterCategory.innerHTML = categories
    .map((c) => `<option value="${c}">${c === "all" ? "All categories" : c}</option>`) 
    .join("");
  el.filterCategory.value = cat === "all" ? "all" : cat;

  // Filter
  let list = tasks.filter((t) => {
    if (q && !(`${t.title} ${t.notes}`.toLowerCase().includes(q))) return false;
    if (status === "active" && t.completedAt) return false;
    if (status === "completed" && !t.completedAt) return false;
    if (status === "overdue" && !isOverdue(t)) return false;
    if (cat !== "all" && (t.category || "General") !== cat) return false;
    if (pri !== "all" && t.priority !== pri) return false;
    return true;
  });

  // Sort
  if (sort === "dueAsc") list.sort((a,b) => (a.due || "") > (b.due || "") ? 1 : -1);
  else if (sort === "dueDesc") list.sort((a,b) => (a.due || "") < (b.due || "") ? 1 : -1);
  else if (sort === "priority") {
    const w = { high: 0, medium: 1, low: 2 };
    list.sort((a,b) => (w[a.priority] ?? 9) - (w[b.priority] ?? 9));
  } else if (sort === "createdDesc") list.sort((a,b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  else list = manualOrder.map((id) => list.find((t) => t && t.id === id)).filter(Boolean);

  // Render
  el.list.innerHTML = "";
  list.forEach((t) => el.list.appendChild(renderItem(t)));
  el.empty.style.display = list.length ? "none" : "block";
}

function renderItem(t) {
  const li = document.createElement("li");
  li.className = "task-item enter";
  li.draggable = true;
  li.dataset.id = t.id;
  const completed = !!t.completedAt;
  const dueStr = t.due ? new Date(t.due).toLocaleDateString() : null;
  const reminderStr = t.reminder ? t.reminder : null;

  li.innerHTML = `
    <input type="checkbox" class="checkbox select" aria-label="Select task" />
    <div>
      <div class="title-line">
        <input type="checkbox" class="checkbox toggle" ${completed ? "checked" : ""} aria-label="Mark complete" />
        <span class="task-title ${completed ? "completed" : ""}">${escapeHtml(t.title)}</span>
        <span class="pill ${t.priority}">${t.priority}</span>
      </div>
      <div class="task-meta">
        ${t.category ? `<span class="pill">${escapeHtml(t.category)}</span>` : ""}
        ${dueStr ? `<span class="pill ${isOverdue(t) && !completed ? "high" : ""}">Due: ${dueStr}</span>` : ""}
        ${reminderStr ? `<span class="pill">⏰ ${reminderStr}</span>` : ""}
      </div>
    </div>
    <div class="task-actions">
      <button class="btn secondary edit">Edit</button>
      <button class="btn danger delete">Delete</button>
    </div>
  `;

  // Wire actions
  li.querySelector(".toggle").addEventListener("change", (e) => {
    t.completedAt = e.target.checked ? nowIso() : null;
    t.updatedAt = nowIso();
    save();
    render();
  });
  li.querySelector(".delete").addEventListener("click", () => removeTask(t.id, li));
  li.querySelector(".edit").addEventListener("click", () => editTask(t));

  // Drag events
  li.addEventListener("dragstart", () => {
    li.classList.add("dragging");
  });
  li.addEventListener("dragend", () => {
    li.classList.remove("dragging");
    // persist order
    manualOrder = Array.from(document.querySelectorAll('.task-item')).map((e) => e.dataset.id);
    save();
  });
  li.addEventListener("dragover", (e) => {
    e.preventDefault();
    const dragging = document.querySelector('.task-item.dragging');
    if (!dragging || dragging === li) return;
    const rect = li.getBoundingClientRect();
    const next = (e.clientY - rect.top) / rect.height > 0.5;
    li.parentElement.insertBefore(dragging, next ? li.nextSibling : li);
  });

  // Select checkbox change updates select-all state
  li.querySelector('.select').addEventListener('change', syncSelectAllState);

  return li;
}

function escapeHtml(str) {
  return (str || "").replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

// CRUD
function addTask() {
  const title = (el.title.value || "").trim();
  if (!title) return;
  const task = {
    id: uid(),
    title,
    notes: (el.notes.value || "").trim(),
    category: (el.category.value || "General").trim() || "General",
    priority: el.priority.value,
    due: el.due.value ? new Date(el.due.value).toISOString() : null,
    reminder: el.reminder.value || null,
    subtasks: (el.subtasks.value || "").split(",").map(s => s.trim()).filter(Boolean).map((s) => ({ id: uid(), title: s, completed: false })),
    completedAt: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  tasks.push(task);
  manualOrder.push(task.id);
  save();
  clearForm();
  render();
}

function editTask(t) {
  const title = prompt("Edit title", t.title);
  if (title === null) return; // cancel
  const notes = prompt("Edit notes", t.notes || "");
  if (notes === null) return;
  const category = prompt("Edit category", t.category || "General");
  if (category === null) return;
  const priority = prompt("Priority (low|medium|high)", t.priority);
  if (priority === null) return;
  t.title = title.trim() || t.title;
  t.notes = notes.trim();
  t.category = (category || "General").trim() || "General";
  t.priority = ["low","medium","high"].includes(priority) ? priority : t.priority;
  t.updatedAt = nowIso();
  save();
  render();
}

function removeTask(id, li) {
  if (li) {
    li.classList.add('leave');
    setTimeout(() => li.remove(), 160);
  }
  tasks = tasks.filter((t) => t.id !== id);
  manualOrder = manualOrder.filter((x) => x !== id);
  save();
  render();
}

function clearForm() {
  el.title.value = "";
  el.notes.value = "";
  el.category.value = "";
  el.priority.value = "medium";
  el.due.value = "";
  el.reminder.value = "";
  el.subtasks.value = "";
}

// Bulk
function syncSelectAllState() {
  const boxes = Array.from(document.querySelectorAll('.task-item .select'));
  const all = boxes.length && boxes.every((b) => b.checked);
  el.selectAll.checked = all;
}
function handleSelectAll(e) {
  const checked = e.target.checked;
  document.querySelectorAll('.task-item .select').forEach((b) => (b.checked = checked));
}
function bulkComplete() {
  const ids = Array.from(document.querySelectorAll('.task-item .select:checked')).map((b) => b.closest('.task-item').dataset.id);
  const ts = nowIso();
  tasks.forEach((t) => { if (ids.includes(t.id)) { t.completedAt = t.completedAt || ts; t.updatedAt = ts; } });
  save();
  render();
}
function bulkDelete() {
  const ids = new Set(Array.from(document.querySelectorAll('.task-item .select:checked')).map((b) => b.closest('.task-item').dataset.id));
  tasks = tasks.filter((t) => !ids.has(t.id));
  manualOrder = manualOrder.filter((id) => !ids.has(id));
  save();
  render();
}

// Import/Export
function exportTasks() {
  const blob = new Blob([JSON.stringify({ tasks, manualOrder }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `tasks-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
function importTasks(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || !Array.isArray(data.tasks)) throw new Error('Invalid file');
      tasks = data.tasks;
      manualOrder = data.manualOrder || tasks.map((t) => t.id);
      save();
      render();
    } catch (e) {
      alert('Failed to import tasks.');
    }
  };
  reader.readAsText(file);
}

// Reminders (simple local notification)
function checkReminders() {
  const now = new Date();
  tasks.forEach((t) => {
    if (!t.reminder || t.completedAt) return;
    const dueDate = t.due ? new Date(t.due) : null;
    const [hh, mm] = (t.reminder || '').split(':');
    if (hh == null) return;
    const reminderDate = new Date(now);
    reminderDate.setHours(Number(hh), Number(mm || 0), 0, 0);
    if (dueDate) {
      reminderDate.setFullYear(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
    }
    const delta = now - reminderDate;
    if (delta > 0 && delta < 60 * 1000) {
      try { new Notification('Task Reminder', { body: t.title }); } catch (_) { /* ignore */ }
    }
  });
}

// Simple local auth (mock)
function toggleAuth() {
  const user = localStorage.getItem('auth.user');
  if (user) {
    localStorage.removeItem('auth.user');
  } else {
    const name = prompt('Enter a username (local only)');
    if (!name) return;
    localStorage.setItem('auth.user', name);
  }
  updateAuthBtn();
}
function updateAuthBtn() {
  const user = localStorage.getItem('auth.user');
  el.authBtn.textContent = user ? `Sign Out (${user})` : 'Sign In';
}

// Event wiring
document.addEventListener('DOMContentLoaded', () => {
  loadTheme();
  load();
  render();
  updateAuthBtn();

  el.addBtn.addEventListener('click', addTask);
  ['keypress'].forEach((evt) => {
    el.title.addEventListener(evt, (e) => { if (e.key === 'Enter') addTask(); });
  });

  el.search.addEventListener('input', render);
  [el.filterStatus, el.filterCategory, el.filterPriority, el.sortOrder].forEach((d) => d.addEventListener('change', render));

  el.selectAll.addEventListener('change', handleSelectAll);
  el.bulkComplete.addEventListener('click', bulkComplete);
  el.bulkDelete.addEventListener('click', bulkDelete);

  el.themeToggle.addEventListener('click', toggleTheme);

  el.exportBtn.addEventListener('click', exportTasks);
  el.importBtn.addEventListener('click', () => el.importFile.click());
  el.importFile.addEventListener('change', (e) => { const f = e.target.files[0]; if (f) importTasks(f); e.target.value = ''; });

  el.authBtn.addEventListener('click', toggleAuth);

  // Notifications permission
  if ("Notification" in window && Notification.permission === 'default') {
    try { Notification.requestPermission(); } catch (_) {}
  }

  setInterval(checkReminders, 30000);
});
