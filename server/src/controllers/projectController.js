import Project from "../models/Project.js";
import Task from "../models/Task.js";
import Comment from "../models/Comment.js";

function accessFilter(userId) {
  return { $or: [{ owner: userId }, { members: userId }] };
}

export async function listProjects(req, res) {
  const projects = await Project.find(accessFilter(req.user._id))
    .populate("owner", "name email")
    .sort({ createdAt: -1 })
    .limit(100);
  res.json(projects);
}

export async function createProject(req, res) {
  const { name, description } = req.body;
  if (!name?.trim()) return res.status(400).json({ message: "Project name is required" });
  const project = await Project.create({ name, description, owner: req.user._id, members: [req.user._id] });
  res.status(201).json(project);
}

export async function updateProject(req, res) {
  const { name, description } = req.body;
  if (name !== undefined && !name.trim()) {
    return res.status(400).json({ message: "Project name is required" });
  }

  const updates = {};
  if (name !== undefined) updates.name = name;
  if (description !== undefined) updates.description = description;

  const project = await Project.findOneAndUpdate(
    { _id: req.params.id, ...accessFilter(req.user._id) },
    updates,
    { new: true, runValidators: true }
  );
  if (!project) return res.status(404).json({ message: "Project not found" });
  res.json(project);
}

export async function deleteProject(req, res) {
  const project = await Project.findOneAndDelete({
    _id: req.params.id,
    ...accessFilter(req.user._id)
  });
  if (!project) return res.status(404).json({ message: "Project not found" });

  const taskIds = await Task.distinct("_id", { project: project._id });
  await Comment.deleteMany({ task: { $in: taskIds } });
  await Task.deleteMany({ project: project._id });
  res.json({ message: "Project deleted" });
}
