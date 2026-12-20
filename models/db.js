const mongoose = require("mongoose");

const MONGO_URI =
  "mongodb+srv://sriuser:harish4488@cluster0.yepajko.mongodb.net/taskapp?retryWrites=true&w=majority";

async function connectDB() {
  await mongoose.connect(MONGO_URI);
  console.log("MongoDB Atlas connected.");
}

module.exports = connectDB;