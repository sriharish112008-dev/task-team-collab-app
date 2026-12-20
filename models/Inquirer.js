const inquirer = require("inquirer");
const mongoose = require("mongoose");
const connectDB = require("./db");
const User = require("./User");
const Project = require("./project");
const Task = require("./Task");
const Comment = require("./Comment");

async function createUser() {
  const answers = await inquirer.prompt([
    { type: "input", name: "name", message: "User Name:" },
    { type: "input", name: "email", message: "Email:" },
    { type: "password", name: "password", message: "Password:", mask: "*" },
    {
      type: "list",
      name: "role",
      message: "Role:",
      choices: ["Admin", "Member"],
    },
  ]);

  const savedUser = await User.create(answers);
  console.log("\nUser saved in MongoDB:", savedUser);
}

async function createProject() {
  const answers = await inquirer.prompt([
    { type: "input", name: "projectName", message: "Project Name:" },
    { type: "input", name: "teamId", message: "Team ID (ObjectId):" },
    { type: "input", name: "description", message: "Description:" },
    { type: "input", name: "deadline", message: "Deadline (YYYY-MM-DD):" },
  ]);

  const projectData = {
    projectName: answers.projectName,
    teamId: answers.teamId,
    description: answers.description,
  };
  if (answers.deadline) {
    projectData.deadline = new Date(answers.deadline);
  }

  const savedProject = await Project.create(projectData);
  console.log("\nProject saved in MongoDB:", savedProject);
}

async function createTask() {
  const answers = await inquirer.prompt([
    { type: "input", name: "title", message: "Task Title:" },
    { type: "input", name: "description", message: "Description:" },
    { type: "input", name: "assignedTo", message: "Assigned To User ID (ObjectId):" },
    { type: "input", name: "projectId", message: "Project ID (ObjectId):" },
    {
      type: "list",
      name: "status",
      message: "Status:",
      choices: ["To Do", "In Progress", "Done"],
    },
    {
      type: "list",
      name: "priority",
      message: "Priority:",
      choices: ["Low", "Medium", "High"],
    },
    { type: "input", name: "dueDate", message: "Due Date (YYYY-MM-DD):" },
  ]);

  const taskData = {
    title: answers.title,
    description: answers.description,
    projectId: answers.projectId,
    status: answers.status,
    priority: answers.priority,
  };
  if (answers.assignedTo) {
    taskData.assignedTo = answers.assignedTo;
  }
  if (answers.dueDate) {
    taskData.dueDate = new Date(answers.dueDate);
  }

  const savedTask = await Task.create(taskData);
  console.log("\nTask saved in MongoDB:", savedTask);
}

async function addComment() {
  const answers = await inquirer.prompt([
    { type: "input", name: "taskId", message: "Task ID (ObjectId):" },
    { type: "input", name: "userId", message: "User ID (ObjectId):" },
    { type: "input", name: "commentText", message: "Comment:" },
  ]);

  const savedComment = await Comment.create(answers);
  console.log("\nComment saved in MongoDB:", savedComment);
}

async function viewAllData() {
  const [users, projects, tasks, comments] = await Promise.all([
    User.find(),
    Project.find(),
    Task.find(),
    Comment.find(),
  ]);

  console.log("\n--- Users ---", users);
  console.log("\n--- Projects ---", projects);
  console.log("\n--- Tasks ---", tasks);
  console.log("\n--- Comments ---", comments);
}

async function run() {
  await connectDB();

  while (true) {
    const { action } = await inquirer.prompt([
      {
        type: "list",
        name: "action",
        message: "Select an option:",
        choices: [
          "Create User",
          "Create Project",
          "Create Task",
          "Add Comment",
          "View All Data",
          "Exit",
        ],
      },
    ]);

    if (action === "Create User") {
      await createUser();
    } else if (action === "Create Project") {
      await createProject();
    } else if (action === "Create Task") {
      await createTask();
    } else if (action === "Add Comment") {
      await addComment();
    } else if (action === "View All Data") {
      await viewAllData();
    } else if (action === "Exit") {
      console.log("Exiting...");
      await mongoose.disconnect();
      break;
    }
  }
}

run().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});