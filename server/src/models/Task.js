import mongoose from "mongoose";

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, default: "" },
  status: { type: String, enum: ["todo", "in-progress", "done"], default: "todo" },
  priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
  assignee: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  dueDate: Date
}, { timestamps: true });

taskSchema.index({ project: 1, status: 1 });
taskSchema.index({ project: 1, createdAt: -1 });
taskSchema.index({ createdBy: 1 });
taskSchema.index({ assignee: 1 });
taskSchema.index({ title: 1 });

export default mongoose.model("Task", taskSchema);
