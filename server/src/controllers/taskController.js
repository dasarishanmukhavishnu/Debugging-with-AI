import mongoose from "mongoose";
import Task from "../models/Task.js";
import Comment from "../models/Comment.js";
import Project from "../models/Project.js";
import User from "../models/User.js";

function projectAccessFilter(userId) {
  return { $or: [{ owner: userId }, { members: userId }] };
}

async function accessibleProjectIds(userId) {
  const projects = await Project.find(projectAccessFilter(userId))
    .select("_id")
    .limit(100)
    .lean();
  return projects.map((project) => project._id);
}

async function findAccessibleTask(taskId, userId) {
  const projectIds = await accessibleProjectIds(userId);
  return Task.findOne({ _id: taskId, project: { $in: projectIds } });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isMember(project, userId) {
  return project.members.some((memberId) => memberId.toString() === userId.toString());
}

export async function listTasks(req, res) {
  const projectIds = await accessibleProjectIds(req.user._id);
  const filter = { project: { $in: projectIds } };
  if (req.query.project) {
    if (!mongoose.isValidObjectId(req.query.project)) {
      return res.status(400).json({ message: "Invalid project ID" });
    }
    filter.project = req.query.project;
  }
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    const search = String(req.query.search).slice(0, 100);
    filter.title = { $regex: escapeRegex(search), $options: "i" };
  }

  const tasks = await Task.find(filter)
    .populate("assignee", "name email")
    .populate("createdBy", "name email")
    .populate("project", "name")
    .sort({ createdAt: -1 })
    .limit(100);
  res.json(tasks);
}

export async function createTask(req, res) {
  const { title, description, project, assignee, priority, dueDate } = req.body;
  if (!title?.trim() || !project) return res.status(400).json({ message: "Title and project are required" });
  if (!mongoose.isValidObjectId(project)) {
    return res.status(400).json({ message: "Invalid project ID" });
  }

  const projectRecord = await Project.findOne({
    _id: project,
    ...projectAccessFilter(req.user._id)
  });
  if (!projectRecord) return res.status(404).json({ message: "Project not found" });

  if (assignee) {
    if (!mongoose.isValidObjectId(assignee)) {
      return res.status(400).json({ message: "Invalid assignee ID" });
    }
    const assigneeRecord = await User.findOne({ _id: assignee });
    if (!assigneeRecord) return res.status(404).json({ message: "Assignee not found" });
    if (!isMember(projectRecord, assignee)) {
      return res.status(403).json({ message: "Assignee is not a project member" });
    }
  }

  const task = await Task.create({ title: title.trim(), description, project, assignee, priority, dueDate, createdBy: req.user._id });
  res.status(201).json(task);
}

export async function updateTask(req, res) {
  const task = await findAccessibleTask(req.params.id, req.user._id);
  if (!task) return res.status(404).json({ message: "Task not found" });

  const allowedFields = ["title", "description", "status", "priority", "project", "assignee", "dueDate"];
  const updates = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) updates[field] = req.body[field];
  }

  if (updates.project && !mongoose.isValidObjectId(updates.project)) {
    return res.status(400).json({ message: "Invalid project ID" });
  }
  if (updates.project) {
    const projectRecord = await Project.findOne({
      _id: updates.project,
      ...projectAccessFilter(req.user._id)
    });
    if (!projectRecord) return res.status(404).json({ message: "Project not found" });
  }
  if (updates.assignee) {
    if (!mongoose.isValidObjectId(updates.assignee)) {
      return res.status(400).json({ message: "Invalid assignee ID" });
    }
    const projectRecord = await Project.findOne({
      _id: updates.project || task.project,
      ...projectAccessFilter(req.user._id)
    });
    const assigneeRecord = await User.findOne({ _id: updates.assignee });
    if (!assigneeRecord) return res.status(404).json({ message: "Assignee not found" });
    if (!projectRecord || !isMember(projectRecord, updates.assignee)) {
      return res.status(403).json({ message: "Assignee is not a project member" });
    }
  }

  const updatedTask = await Task.findByIdAndUpdate(task._id, updates, {
    new: true,
    runValidators: true
  });
  if (!updatedTask) return res.status(404).json({ message: "Task not found" });
  res.json(updatedTask);
}

export async function deleteTask(req, res) {
  const task = await findAccessibleTask(req.params.id, req.user._id);
  if (!task) return res.status(404).json({ message: "Task not found" });
  await Task.findByIdAndDelete(task._id);
  await Comment.deleteMany({ task: task._id });
  res.json({ message: "Task deleted" });
}

export async function addComment(req, res) {
  const { body } = req.body;
  if (!body?.trim()) return res.status(400).json({ message: "Comment cannot be empty" });
  const task = await findAccessibleTask(req.params.id, req.user._id);
  if (!task) return res.status(404).json({ message: "Task not found" });
  const comment = await Comment.create({ task: req.params.id, author: req.user._id, body });
  res.status(201).json(comment);
}

export async function getComments(req, res) {
  const task = await findAccessibleTask(req.params.id, req.user._id);
  if (!task) return res.status(404).json({ message: "Task not found" });

  const comments = await Comment.find({ task: req.params.id })
    .populate("author", "name")
    .sort({ createdAt: 1 })
    .limit(100);
  res.json(comments);
}
