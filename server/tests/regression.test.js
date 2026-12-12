import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import mongoose from "mongoose";
import Comment from "../src/models/Comment.js";
import Project from "../src/models/Project.js";
import Task from "../src/models/Task.js";
import User from "../src/models/User.js";
import {
  addComment,
  createTask,
  getComments,
  listTasks,
  updateTask
} from "../src/controllers/taskController.js";
import {
  createProject,
  deleteProject,
  listProjects,
  updateProject
} from "../src/controllers/projectController.js";
import { getDashboard } from "../src/controllers/dashboardController.js";
import { register } from "../src/controllers/authController.js";

const originalMethods = new Map();

function mockMethod(object, name, implementation) {
  const key = `${object.modelName || object.name}.${name}`;
  if (!originalMethods.has(key)) {
    originalMethods.set(key, object[name]);
  }
  object[name] = implementation;
}

function query(result) {
  const chain = {
    populate() { return chain; },
    sort() { return chain; },
    limit() { return chain; },
    select() { return chain; },
    lean() { return Promise.resolve(result); },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    }
  };
  return chain;
}

function response() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

function user(id = new mongoose.Types.ObjectId()) {
  return { _id: id, role: "member" };
}

afterEach(() => {
  for (const [key, method] of originalMethods) {
    const [modelName, methodName] = key.split(".");
    const object = [Project, Task, Comment, User].find((item) => item.modelName === modelName);
    if (object) object[methodName] = method;
  }
  originalMethods.clear();
});

test("BUG-001: task creation rejects a nonexistent project", async () => {
  const projectId = new mongoose.Types.ObjectId();
  mockMethod(Project, "findOne", () => query(null));
  mockMethod(Task, "create", async () => {
    assert.fail("Task.create must not run for a nonexistent project");
  });

  const res = response();
  await createTask(
    { user: user(), body: { title: "Task", project: projectId.toString() } },
    res
  );

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Project not found");
});

test("BUG-001: task creation validates assignee membership", async () => {
  const projectId = new mongoose.Types.ObjectId();
  const assigneeId = new mongoose.Types.ObjectId();
  mockMethod(Project, "findOne", () => query({ _id: projectId, members: [user()._id] }));
  mockMethod(User, "findOne", () => query(null));
  mockMethod(Task, "create", async () => {
    assert.fail("Task.create must not run for a nonexistent assignee");
  });

  const res = response();
  await createTask(
    {
      user: user(),
      body: { title: "Task", project: projectId.toString(), assignee: assigneeId.toString() }
    },
    res
  );

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Assignee not found");
});

test("new users can create two tasks in their own project", async () => {
  const ownerId = new mongoose.Types.ObjectId();
  const projectId = new mongoose.Types.ObjectId();
  const createdTitles = [];
  mockMethod(Project, "findOne", () => query({ _id: projectId, owner: ownerId, members: [ownerId] }));
  mockMethod(Task, "create", async (payload) => {
    createdTitles.push(payload.title);
    return { _id: new mongoose.Types.ObjectId(), ...payload };
  });

  for (const title of ["Task 1", "Task 2"]) {
    const res = response();
    await createTask(
      { user: user(ownerId), body: { title, project: projectId.toString() } },
      res
    );
    assert.equal(res.statusCode, 201);
  }

  assert.deepEqual(createdTitles, ["Task 1", "Task 2"]);
});

test("verification: register, create project, then create Task 1 and Task 2", async () => {
  process.env.JWT_SECRET = "verification-secret";
  const ownerId = new mongoose.Types.ObjectId();
  const projectId = new mongoose.Types.ObjectId();
  mockMethod(User, "findOne", async (filter) => filter.email
    ? null
    : { _id: ownerId });
  mockMethod(User, "create", async () => ({
    _id: ownerId,
    name: "Flow User",
    email: "flow@example.com",
    role: "member"
  }));

  const registerRes = response();
  await register({
    body: { name: "Flow User", email: "flow@example.com", password: "long-enough" }
  }, registerRes);
  assert.equal(registerRes.statusCode, 201);

  mockMethod(Project, "create", async (payload) => ({
    _id: projectId,
    ...payload
  }));
  const projectRes = response();
  await createProject({
    user: { _id: ownerId, role: "member" },
    body: { name: "New Project", description: "Verification" }
  }, projectRes);
  assert.equal(projectRes.statusCode, 201);

  mockMethod(Project, "findOne", () => query({
    _id: projectId,
    owner: ownerId,
    members: [ownerId]
  }));
  const createdTasks = [];
  mockMethod(Task, "create", async (payload) => {
    createdTasks.push(payload);
    return { _id: new mongoose.Types.ObjectId(), ...payload };
  });

  for (const [title, assignee] of [["Task 1", undefined], ["Task 2", ownerId.toString()]]) {
    const taskRes = response();
    await createTask({
      user: { _id: ownerId, role: "member" },
      body: { title, project: projectId.toString(), assignee }
    }, taskRes);
    assert.equal(taskRes.statusCode, 201);
  }
  assert.deepEqual(createdTasks, [
    { title: "Task 1", description: undefined, project: projectId.toString(), assignee: undefined, priority: undefined, dueDate: undefined, createdBy: ownerId },
    { title: "Task 2", description: undefined, project: projectId.toString(), assignee: ownerId.toString(), priority: undefined, dueDate: undefined, createdBy: ownerId }
  ]);
});

test("projects endpoint includes projects owned by the logged-in user", async () => {
  const userId = new mongoose.Types.ObjectId();
  const ownedProject = { _id: new mongoose.Types.ObjectId(), name: "My project", owner: userId };
  mockMethod(Project, "find", (filter) => {
    assert.deepEqual(filter.$or, [{ owner: userId }, { members: userId }]);
    return query([ownedProject]);
  });

  const res = response();
  await listProjects({ user: user(userId) }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, [ownedProject]);
});

test("Task model has no unique project or creator constraints", () => {
  for (const [_fields, options] of Task.schema.indexes()) {
    assert.notEqual(options.unique, true);
  }
  assert.equal(Task.schema.path("project").options.unique, undefined);
  assert.equal(Task.schema.path("createdBy").options.unique, undefined);
});

test("BUG-002: comment creation rejects a nonexistent task", async () => {
  const taskId = new mongoose.Types.ObjectId();
  mockMethod(Project, "find", () => query([]));
  mockMethod(Task, "findOne", () => query(null));
  mockMethod(Comment, "create", async () => {
    assert.fail("Comment.create must not run for a nonexistent task");
  });

  const res = response();
  await addComment(
    { user: user(), params: { id: taskId.toString() }, body: { body: "Comment" } },
    res
  );

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Task not found");
});

test("BUG-003: project deletion cascades to tasks and comments", async () => {
  const projectId = new mongoose.Types.ObjectId();
  const taskIds = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
  let commentsDeleted = false;
  let tasksDeleted = false;
  mockMethod(Project, "findOneAndDelete", () => query({ _id: projectId }));
  mockMethod(Task, "distinct", async (field, filter) => {
    assert.equal(field, "_id");
    assert.deepEqual(filter, { project: projectId });
    return taskIds;
  });
  mockMethod(Comment, "deleteMany", async (filter) => {
    assert.deepEqual(filter, { task: { $in: taskIds } });
    commentsDeleted = true;
  });
  mockMethod(Task, "deleteMany", async (filter) => {
    assert.deepEqual(filter, { project: projectId });
    tasksDeleted = true;
  });

  const res = response();
  await deleteProject(
    { user: user(), params: { id: projectId.toString() } },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.message, "Project deleted");
  assert.equal(commentsDeleted, true);
  assert.equal(tasksDeleted, true);
});

test("BUG-004 and BUG-005: dashboard includes creator or assignee and counts statuses strictly", async () => {
  const userId = new mongoose.Types.ObjectId();
  let pipeline;
  mockMethod(Task, "aggregate", async (value) => {
    pipeline = value;
    return [
      { _id: "todo", count: 2 },
      { _id: "in-progress", count: 1 },
      { _id: "done", count: 3 }
    ];
  });

  const res = response();
  await getDashboard({ user: user(userId) }, res);

  assert.deepEqual(pipeline[0].$match.$or, [
    { createdBy: userId },
    { assignee: userId }
  ]);
  assert.deepEqual(res.body, {
    total: 6,
    completed: 3,
    inProgress: 1,
    pending: 2,
    completionRate: 50
  });
});

test("project update IDOR returns 404 without exposing or modifying another user's project", async () => {
  const projectId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  mockMethod(Project, "findOneAndUpdate", async (filter) => {
    assert.equal(filter._id, projectId.toString());
    assert.deepEqual(filter.$or, [{ owner: userId }, { members: userId }]);
    return null;
  });

  const res = response();
  await updateProject(
    {
      user: user(userId),
      params: { id: projectId.toString() },
      body: { name: "Unauthorized change" }
    },
    res
  );

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Project not found");
});

test("task update IDOR returns 404 without exposing another user's task", async () => {
  const taskId = new mongoose.Types.ObjectId();
  mockMethod(Project, "find", () => query([]));
  mockMethod(Task, "findOne", () => query(null));

  const res = response();
  await updateTask(
    {
      user: user(),
      params: { id: taskId.toString() },
      body: { status: "done" }
    },
    res
  );

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Task not found");
});

test("comment read IDOR returns 404 for an inaccessible task", async () => {
  const taskId = new mongoose.Types.ObjectId();
  mockMethod(Project, "find", () => query([]));
  mockMethod(Task, "findOne", () => query(null));
  mockMethod(Comment, "find", () => {
    assert.fail("Comment.find must not run for an inaccessible task");
  });

  const res = response();
  await getComments(
    { user: user(), params: { id: taskId.toString() } },
    res
  );

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Task not found");
});

test("task search escapes regex metacharacters and limits results", async () => {
  const projectIds = [new mongoose.Types.ObjectId()];
  let taskFilter;
  let limit;

  mockMethod(Project, "find", () => query(projectIds.map((_id) => ({ _id }))));
  mockMethod(Task, "find", (filter) => {
    taskFilter = filter;
    const chain = query([]);
    chain.limit = (value) => {
      limit = value;
      return chain;
    };
    return chain;
  });

  const res = response();
  await listTasks(
    { user: user(), query: { search: "a+b?" } },
    res
  );

  assert.equal(taskFilter.title.$regex, "a\\+b\\?");
  assert.equal(taskFilter.title.$options, "i");
  assert.equal(limit, 100);
  assert.deepEqual(res.body, []);
});

test("registration rejects passwords shorter than 8 characters", async () => {
  mockMethod(User, "findOne", async () => {
    assert.fail("User.findOne must not run for an invalid password");
  });

  const res = response();
  await register(
    {
      body: {
        name: "Test User",
        email: "test@example.com",
        password: "short"
      }
    },
    res
  );

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, "Password must be at least 8 characters");
});

test("registration sanitizes internal errors", async () => {
  mockMethod(User, "findOne", async () => {
    throw new Error("database credentials leaked");
  });

  const res = response();
  await register(
    {
      body: {
        name: "Test User",
        email: "test@example.com",
        password: "long-enough"
      }
    },
    res
  );

  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.body, { message: "Internal server error" });
});
