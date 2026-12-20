const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
  {
    projectName: { type: String, required: true, trim: true },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "Team", required: true },
    description: { type: String, default: "" },
    deadline: { type: Date }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Project", projectSchema);