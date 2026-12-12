import Task from "../models/Task.js";

export async function getDashboard(req, res) {
  const counts = await Task.aggregate([
    {
      $match: {
        $or: [{ createdBy: req.user._id }, { assignee: req.user._id }]
      }
    },
    { $group: { _id: "$status", count: { $sum: 1 } } }
  ]);

  const countByStatus = Object.fromEntries(counts.map(({ _id, count }) => [_id, count]));
  const completed = countByStatus.done || 0;
  const inProgress = countByStatus["in-progress"] || 0;
  const pending = countByStatus.todo || 0;
  const total = completed + inProgress + pending;

  res.json({
    total,
    completed,
    inProgress,
    pending,
    completionRate: total ? Math.round((completed / total) * 100) : 0
  });
}
