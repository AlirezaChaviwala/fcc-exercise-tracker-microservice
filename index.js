const express = require("express");
const app = express();
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

const userSchema = new mongoose.Schema({
  username: { type: String, required: true },
});

const User = mongoose.model("Users", userSchema);

const exerciseSchema = new mongoose.Schema({
  userId: { type: mongoose.SchemaTypes.ObjectId, required: true, ref: "Users" },
  description: { type: String, required: true },
  duration: { type: Number, required: true },
  date: { type: Date, required: true },
});

const Exercise = mongoose.model("Exercises", exerciseSchema);

app.use(cors());
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static("public"));
app.get("/", (req, res) => {
  res.sendFile(__dirname + "/views/index.html");
});

const submitUserHandler = async (req, res, next) => {
  const { username } = req.body;

  if (!username) {
    return res.status(400).json({ error: "Username is required" });
  }

  const newUser = new User({ username });
  await newUser.save();

  res.json({ username: newUser.username, _id: newUser._id });

  try {
  } catch (error) {
    next(new Error("Internal Server Error"));
  }
};

const getAllUsersHandler = async (req, res, next) => {
  try {
    const allUsers = await User.find().lean();
    res.json(allUsers);
  } catch (error) {
    next(new Error("Internal Server Error"));
  }
};

const validateQueryParams = (from, to, limit) => {
  if (
    (from && new Date(from).toString() === "Invalid Date") ||
    (to && new Date(to).toString() === "Invalid Date")
  ) {
    return { status: 400, error: "Invalid date format" };
  }

  if (from && to && new Date(from) > new Date(to)) {
    return { status: 400, error: "from date must be less than to date" };
  }

  if (limit && typeof Number(limit) !== "number") {
    return { status: 400, error: "limit must be a number" };
  }

  return { status: null, error: null };
};
app.route("/api/users").post(submitUserHandler).get(getAllUsersHandler);

app.post("/api/users/:id/exercises", async (req, res, next) => {
  const { id: userId } = req.params;
  const { description, duration, date } = req.body;

  if (!userId || !description || !duration) {
    res
      .status(400)
      .json({ error: "id, description and duration are required" });
  }

  try {
    const existingUser = await User.findById(userId).lean();
    if (!existingUser) {
      return res.status(400).json({ error: "User not found" });
    }

    if (date && new Date(date).toString() === "Invalid Date") {
      return res.status(400).json({ error: "Invalid date format" });
    }

    const exerciseDate = date ? new Date(date) : new Date();

    const newExercise = new Exercise({
      userId: existingUser._id,
      description,
      duration,
      date: exerciseDate,
    });

    await newExercise.save();

    res.json({
      username: existingUser.username,
      _id: existingUser._id,
      date: exerciseDate.toDateString(),
      duration: newExercise.duration,
      description: newExercise.description,
    });
  } catch (error) {
    next(new Error("Internal Server Error"));
  }
});

app.get("/api/users/:id/logs?", async (req, res, next) => {
  const { id: userId } = req.params;
  const { from, to, limit } = req.query;

  if (!userId) {
    return res.status(400).json({ error: "id is required" });
  }

  try {
    const existingUser = await User.findById(userId).lean();
    if (!existingUser) {
      return res.status(400).json({ error: "User not found" });
    }

    let exercises;
    let responseObject = {};
    let baseQuery = { userId: existingUser._id };

    if (from || to || limit) {
      const { status, error } = validateQueryParams(from, to, limit);

      if (status && error) {
        return res.status(status).json({ error });
      }

      if (from) {
        baseQuery = {
          ...baseQuery,
          date: { $gte: new Date(from) },
        };

        responseObject = {
          from: new Date(from).toDateString(),
        };
      }

      if (to) {
        baseQuery = {
          ...baseQuery,
          date: { $lte: new Date(to) },
        };

        responseObject = {
          ...responseObject,
          to: new Date(to).toDateString(),
        };
      }

      exercises = await Exercise.find(baseQuery).limit(Number(limit)).lean();
    } else {
      exercises = await Exercise.find({ userId: existingUser._id }).lean();
    }

    const formattedExercises = exercises.map((exercise) => ({
      description: exercise.description,
      duration: exercise.duration,
      date: exercise.date.toDateString(),
    }));

    responseObject = {
      ...responseObject,
      username: existingUser.username,
      _id: existingUser._id,
      count: formattedExercises.length,
      log: formattedExercises,
    };

    res.json(responseObject);
  } catch (error) {
    next(new Error("Internal Server Error"));
  }
});

app.use((err, req, res, next) => {
  if (err) {
    const errorMessage = err.message || "Internal Server Error";
    return res.status(500).json({ error: errorMessage });
  }
  next();
});

const listener = app.listen(process.env.PORT || 3000, () => {
  console.log("Your app is listening on port " + listener.address().port);
});
