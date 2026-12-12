import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import api, { clearStoredSession, restoreSession, storeSession } from "./api";
import React, { useEffect, useState } from "react";


function errorMessage(error, fallback) {
  return error.response?.data?.message || fallback;
}

function Auth({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      const endpoint = mode === "login" ? "/auth/login" : "/auth/register";
      const payload = mode === "login" ? { email, password } : { name, email, password };
      const { data } = await api.post(endpoint, payload);
      storeSession(data.token, data.user);
      onLogin(data.user);
    } catch (requestError) {
      setError(errorMessage(requestError, mode === "login" ? "Login failed" : "Registration failed"));
    }
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
  }

  return <div className="auth-card">
    <h1>{mode === "login" ? "Welcome to TaskFlow" : "Create your account"}</h1>
    <p>{mode === "login" ? "Sign in to manage your projects." : "Register to start managing projects."}</p>
    <form onSubmit={submit}>
      {mode === "register" && <label>Name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>}
      <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
      <label>Password<input type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
      {error && <p className="error">{error}</p>}
      <button>{mode === "login" ? "Sign in" : "Register"}</button>
    </form>
    <div className="auth-switch">
      <span>{mode === "login" ? "New to TaskFlow?" : "Already have an account?"}</span>
      <button type="button" className="secondary" onClick={() => switchMode(mode === "login" ? "register" : "login")}>
        {mode === "login" ? "Create account" : "Sign in"}
      </button>
    </div>
    {mode === "login" && <small>Training demo: admin@taskflow.local / Admin123!</small>}
  </div>;
}

function Dashboard({ user }) {
  const [stats, setStats] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [project, setProject] = useState("");
  const [assignee, setAssignee] = useState("");
  const [search, setSearch] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [editingProject, setEditingProject] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [taskStatus, setTaskStatus] = useState("todo");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [openComments, setOpenComments] = useState({});
  const [commentsByTask, setCommentsByTask] = useState({});
  const [commentDrafts, setCommentDrafts] = useState({});

  async function load() {
    try {
      const [dashboard, taskList, projectList] = await Promise.all([
        api.get("/dashboard"),
        api.get("/tasks"),
        api.get("/projects")
      ]);
      setStats(dashboard.data);
      setTasks(taskList.data);
      setProjects(projectList.data);
      setProject((current) => projectList.data.some((item) => item._id === current)
        ? current
        : projectList.data[0]?._id || "");
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not load dashboard"));
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function addTask(event) {
    event.preventDefault();
    setError("");
    if (!project) {
      setError("Select a project before adding a task");
      return;
    }
    try {
      const payload = { title, project };
      if (assignee.trim()) payload.assignee = assignee.trim();
      await api.post("/tasks", payload);
      setTitle("");
      setAssignee("");
      await load();
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not create task"));
    }
  }

  async function updateTask(taskId, payload) {
    setError("");
    try {
      await api.put(`/tasks/${taskId}`, payload);
      setEditingTask(null);
      await load();
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not update task"));
    }
  }

  async function removeTask(taskId) {
    setError("");
    try {
      await api.delete(`/tasks/${taskId}`);
      await load();
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not delete task"));
    }
  }

  async function addProject(event) {
    event.preventDefault();
    setError("");
    try {
      const { data: createdProject } = await api.post("/projects", { name: projectName, description: projectDescription });
      setProjectName("");
      setProjectDescription("");
      setProject(createdProject._id);
      await load();
      setProject(createdProject._id);
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not create project"));
    }
  }

  async function saveProject(event) {
    event.preventDefault();
    setError("");
    try {
      await api.put(`/projects/${editingProject._id}`, {
        name: projectName,
        description: projectDescription
      });
      setEditingProject(null);
      setProjectName("");
      setProjectDescription("");
      await load();
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not update project"));
    }
  }

  async function removeProject(projectId) {
    if (!window.confirm("Delete this project and all of its tasks?")) return;
    setError("");
    try {
      await api.delete(`/projects/${projectId}`);
      await load();
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not delete project"));
    }
  }

  function beginProjectEdit(item) {
    setEditingProject(item);
    setProjectName(item.name);
    setProjectDescription(item.description || "");
  }

  function beginTaskEdit(task) {
    setEditingTask(task._id);
    setTaskStatus(task.status);
    setTaskAssignee(task.assignee?._id || "");
  }

  async function toggleComments(taskId) {
    const isOpen = openComments[taskId];
    setOpenComments((current) => ({ ...current, [taskId]: !isOpen }));
    if (isOpen || commentsByTask[taskId]) return;
    try {
      const { data } = await api.get(`/tasks/${taskId}/comments`);
      setCommentsByTask((current) => ({ ...current, [taskId]: data }));
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not load comments"));
    }
  }

  async function addComment(event, taskId) {
    event.preventDefault();
    const body = commentDrafts[taskId]?.trim();
    if (!body) return;
    try {
      await api.post(`/tasks/${taskId}/comments`, { body });
      setCommentDrafts((current) => ({ ...current, [taskId]: "" }));
      const { data } = await api.get(`/tasks/${taskId}/comments`);
      setCommentsByTask((current) => ({ ...current, [taskId]: data }));
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not add comment"));
    }
  }

  const visibleTasks = tasks.filter((task) => task.title.toLowerCase().includes(search.toLowerCase()));

  return <main className="container">
    <section className="hero">
      <div><p className="eyebrow">WORKSPACE OVERVIEW</p><h1>Your work, in one place.</h1><p>Plan projects, track tasks and keep your team moving.</p></div>
      <div className="hero-mark">TF</div>
    </section>
    {error && <p className="error">{error}</p>}
    <section className="stats">
      <div className="stat"><span>Total tasks</span><strong>{stats?.total ?? "—"}</strong></div>
      <div className="stat"><span>Completed</span><strong>{stats?.completed ?? "—"}</strong></div>
      <div className="stat"><span>In progress</span><strong>{stats?.inProgress ?? "—"}</strong></div>
      <div className="stat"><span>Completion</span><strong>{stats?.completionRate ?? 0}%</strong></div>
    </section>

    <section className="panel">
      <div className="section-head">
        <div><p className="eyebrow">TASK MANAGEMENT</p><h2>Tasks</h2></div>
        <input className="search" placeholder="Search tasks..." value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      <form className="new-task" onSubmit={addTask}>
        <input placeholder="What needs to be done?" value={title} onChange={(event) => setTitle(event.target.value)} required />
        <select value={project} onChange={(event) => setProject(event.target.value)} required>
          <option value="">Select project</option>
          {projects.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
        </select>
        <input placeholder="Assignee user ID (optional)" value={assignee} onChange={(event) => setAssignee(event.target.value)} />
        <button disabled={!title.trim() || !project}>Add task</button>
      </form>
      {error && <p className="error task-error">{error}</p>}
      <div className="task-list">
        {visibleTasks.map((task) => <article className="task" key={task._id}>
          <div>
            <strong>{task.title}</strong>
            <p>{task.project?.name || "Project"} · {task.assignee?.name || "Unassigned"}</p>
          </div>
          {editingTask === task._id ? <div className="task-editor">
            <select value={taskStatus} onChange={(event) => setTaskStatus(event.target.value)}>
              <option value="todo">Todo</option>
              <option value="in-progress">In progress</option>
              <option value="done">Done</option>
            </select>
            <input value={taskAssignee} placeholder="Assignee user ID" onChange={(event) => setTaskAssignee(event.target.value)} />
          </div> : <span className={`status ${task.status}`}>{task.status}</span>}
          <div className="actions">
            {editingTask === task._id
              ? <button onClick={() => updateTask(task._id, { status: taskStatus, assignee: taskAssignee || null })}>Save</button>
              : <button className="secondary" onClick={() => beginTaskEdit(task)}>Edit</button>}
            <button className="secondary" onClick={() => toggleComments(task._id)}>{openComments[task._id] ? "Hide comments" : "Comments"}</button>
            <button className="danger" onClick={() => removeTask(task._id)}>Delete</button>
          </div>
          {openComments[task._id] && <div className="comments">
            {(commentsByTask[task._id] || []).map((comment) => <div className="comment" key={comment._id}>
              <strong>{comment.author?.name || "User"}</strong>
              <p>{comment.body}</p>
            </div>)}
            {!commentsByTask[task._id]?.length && <p className="empty">No comments yet.</p>}
            <form onSubmit={(event) => addComment(event, task._id)}>
              <input value={commentDrafts[task._id] || ""} onChange={(event) => setCommentDrafts((current) => ({ ...current, [task._id]: event.target.value }))} placeholder="Add a comment..." required />
              <button>Add comment</button>
            </form>
          </div>}
        </article>)}
        {!visibleTasks.length && <p className="empty">No tasks found.</p>}
      </div>
    </section>

    <section className="panel projects">
      <div className="section-head">
        <div><p className="eyebrow">YOUR WORKSPACES</p><h2>Projects</h2></div>
      </div>
      <form className="project-form" onSubmit={editingProject ? saveProject : addProject}>
        <input placeholder="Project name" value={projectName} onChange={(event) => setProjectName(event.target.value)} required />
        <input placeholder="Description" value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)} />
        <button>{editingProject ? "Save project" : "Create project"}</button>
        {editingProject && <button type="button" className="secondary" onClick={() => {
          setEditingProject(null);
          setProjectName("");
          setProjectDescription("");
        }}>Cancel</button>}
      </form>
      {projects.map((item) => <div className="project-row" key={item._id}>
        <div><strong>{item.name}</strong><p>{item.description}</p></div>
        <div className="project-actions">
          <span>{item.owner?.name || "Owner"}</span>
          <button className="secondary" onClick={() => beginProjectEdit(item)}>Edit</button>
          <button className="danger" onClick={() => removeProject(item._id)}>Delete</button>
        </div>
      </div>)}
      {!projects.length && <p className="empty">No projects yet.</p>}
    </section>
  </main>;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [sessionChecking, setSessionChecking] = useState(true);
  const [authKey, setAuthKey] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    restoreSession().then((restoredUser) => {
      if (active) {
        setUser(restoredUser);
        setSessionChecking(false);
      }
    });

    function handleUnauthorized() {
      setUser(null);
      setSessionChecking(false);
      setAuthKey((current) => current + 1);
    }
    window.addEventListener("taskflow:unauthorized", handleUnauthorized);
    return () => {
      active = false;
      window.removeEventListener("taskflow:unauthorized", handleUnauthorized);
    };
  }, []);

  function logout() {
    clearStoredSession();
    setUser(null);
    setAuthKey((current) => current + 1);
    navigate("/");
  }

  if (sessionChecking) return <main className="container"><p className="empty">Restoring session...</p></main>;

  return <>
    <header className="topbar">
      <Link to="/" className="brand"><span>TF</span> TaskFlow</Link>
      <div className="top-actions">
        {user
          ? <><span className="user-label">{user.name} · {user.role}</span><button className="secondary" onClick={logout}>Sign out</button></>
          : <span className="user-label">Codebase Detective Challenge</span>}
      </div>
    </header>
    <Routes>
      <Route path="/" element={user ? <Dashboard user={user} /> : <Auth key={authKey} onLogin={setUser} />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  </>;
}
