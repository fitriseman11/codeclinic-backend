const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { HttpsError } = require("firebase-functions/v2/https");
const { codingTaskFor, publicCodingTask, matchesCodingAnswer } = require("./advanced_coding");

initializeApp();
const db = getFirestore();
const levels = ["Beginner", "Intermediate", "Advanced"];
const dayMs = 24 * 60 * 60 * 1000;
const defaultSchool = "SMK Seri Wangsa";

const users = db.collection("users");
const stats = db.collection("student_stats");
const admins = db.collection("admins");
const modules = db.collection("modules");
const quiz = db.collection("quiz_questions");
const questions = db.collection("questions");
const options = db.collection("question_options");
const deletedAccounts = db.collection("deleted_accounts");

function malaysiaDay(ms) {
  return new Date(ms + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function positiveInteger(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new HttpsError("invalid-argument", `Invalid ${label}.`);
  }
  return value;
}

function inputText(value, label, max, required = true) {
  const text = typeof value === "string" ? value.trim() : "";
  if ((required && !text) || text.length > max) {
    throw new HttpsError("invalid-argument", `Check the ${label} field (maximum ${max} characters).`);
  }
  return text;
}

function accuracy(correct, attempts) {
  return attempts ? Math.round(100 * correct / attempts) : 0;
}

function requireProfile(snapshot) {
  if (!snapshot.exists) {
    throw new HttpsError("failed-precondition", "Please complete your CodeClinic registration.");
  }
  return snapshot.data();
}

async function requireUnlockedLevel(transaction, profileRef, question) {
  const levelIndex = levels.indexOf(question.difficulty);
  for (const difficulty of levels.slice(0, Math.max(0, levelIndex))) {
    const prerequisites = await transaction.get(
      quiz.where("module_id", "==", question.module_id).where("difficulty", "==", difficulty).select(),
    );
    if (prerequisites.empty) {
      throw new HttpsError("failed-precondition", `Waiting for ${difficulty} questions in this module.`);
    }
    const solved = await transaction.getAll(
      ...prerequisites.docs.map((document) => profileRef.collection("solved").doc(document.id)),
    );
    if (solved.some((document) => !document.exists)) {
      throw new HttpsError("failed-precondition", `Complete ${difficulty} to unlock ${question.difficulty}.`);
    }
  }
}

async function getCodingTasks(uid, data) {
  if (!Array.isArray(data.question_ids) || data.question_ids.length > 100) {
    throw new HttpsError("invalid-argument", "Request up to 100 question IDs.");
  }
  const ids = [...new Set(data.question_ids.map((id) => positiveInteger(id, "question ID")))];
  if (ids.length === 0) return {};

  const profileRef = users.doc(uid);
  return db.runTransaction(async (transaction) => {
    const [profile, ...views] = await transaction.getAll(
      profileRef, ...ids.map((id) => quiz.doc(String(id))),
    );
    requireProfile(profile);
    const advanced = views.filter((view) => view.exists && view.get("difficulty") === "Advanced");
    if (advanced.length === 0) return {};
    const keys = await transaction.getAll(...advanced.map((view) => questions.doc(view.id)));
    const checkedModules = new Set();
    const result = {};
    for (const [index, view] of advanced.entries()) {
      const key = keys[index];
      if (!key.exists) continue;
      const question = view.data();
      const task = codingTaskFor(Number(view.id), question, key.data());
      if (!task) continue;
      if (!checkedModules.has(question.module_id)) {
        await requireUnlockedLevel(transaction, profileRef, question);
        checkedModules.add(question.module_id);
      }
      result[view.id] = publicCodingTask(task);
    }
    return result;
  });
}

// Older accounts have attempts but no review list. Reconstruct it once in
// chronological order, then maintain it in the same transaction as each grade.
async function readReviewIds(transaction, ref, summary) {
  const stored = summary.get("review_ids");
  if (Array.isArray(stored)) return new Set(stored);
  const pending = new Set();
  if (!summary.exists) return pending;
  const history = await transaction.get(ref.collection("attempts")
    .orderBy("attempted_at").select("question_id", "is_correct"));
  for (const row of history.docs) {
    const id = Number(row.get("question_id"));
    if (!Number.isSafeInteger(id) || id <= 0) continue;
    if (row.get("is_correct")) pending.delete(id);
    else pending.add(id);
  }
  return pending;
}

async function reviewIdsForProfile(ref, summary) {
  let ids = summary.get("review_ids");
  if (!Array.isArray(ids) && summary.exists) {
    ids = await db.runTransaction(async (transaction) => {
      const latest = await transaction.get(summary.ref);
      const pending = await readReviewIds(transaction, ref, latest);
      if (latest.exists && !Array.isArray(latest.get("review_ids"))) {
        transaction.update(summary.ref, { review_ids: [...pending] });
      }
      return [...pending];
    });
  }
  if (!ids?.length) return [];
  const active = await db.getAll(...ids.map((id) => quiz.doc(String(id))), { fieldMask: ["question_code"] });
  return active.filter((doc) => doc.exists).map((doc) => Number(doc.id));
}

async function submitAttempt(uid, data) {
  const questionId = positiveInteger(data.question_id, "question ID");
  const codeAnswer = data.code_answer === undefined
    ? null : inputText(data.code_answer, "code line", 500);
  const optionId = codeAnswer === null
    ? positiveInteger(data.selected_option_id, "option ID") : null;
  if (codeAnswer !== null && (data.selected_option_id !== undefined || /[\r\n]/.test(codeAnswer))) {
    throw new HttpsError("invalid-argument", "Submit one line of code.");
  }
  if (typeof data.attempt_id !== "string" || !/^[a-zA-Z0-9]{20}$/.test(data.attempt_id)) {
    throw new HttpsError("invalid-argument", "Invalid attempt ID.");
  }
  const timeSpent = Number.isSafeInteger(data.time_spent_seconds)
    ? Math.max(0, Math.min(data.time_spent_seconds, 86400))
    : 0;
  const profileRef = users.doc(uid);
  const statsRef = stats.doc(uid);
  const attemptRef = profileRef.collection("attempts").doc(data.attempt_id);
  const solvedRef = profileRef.collection("solved").doc(String(questionId));
  const publicRef = quiz.doc(String(questionId));
  const privateRef = questions.doc(String(questionId));
  const now = Date.now();
  const today = malaysiaDay(now);
  const yesterday = malaysiaDay(now - dayMs);

  return db.runTransaction(async (transaction) => {
    const [profile, summary, previous, solved, publicQuestion, privateQuestion] =
      await transaction.getAll(profileRef, statsRef, attemptRef, solvedRef, publicRef, privateRef);
    requireProfile(profile);
    if (previous.exists) {
      const attempt = previous.data();
      if (attempt.question_id !== questionId || attempt.selected_option_id !== optionId ||
          (attempt.code_answer ?? null) !== codeAnswer) {
        throw new HttpsError("already-exists", "This attempt has already been saved.");
      }
      return attempt.result;
    }
    if (!publicQuestion.exists || !privateQuestion.exists) {
      throw new HttpsError("not-found", "This question is no longer available.");
    }
    const view = publicQuestion.data();
    await requireUnlockedLevel(transaction, profileRef, view);
    const question = privateQuestion.data();
    const codingTask = codingTaskFor(questionId, view, question);
    let correctId = null;
    let optionExplanations = {};
    let isCorrect;
    if (codingTask) {
      if (codeAnswer === null) {
        throw new HttpsError("failed-precondition", "This question now requires a typed line of code. Reopen the quiz.");
      }
      isCorrect = matchesCodingAnswer(codingTask, codeAnswer);
    } else {
      if (codeAnswer !== null || !view.options.some((item) => item.id === optionId)) {
        throw new HttpsError("failed-precondition", "Question options have changed. Reopen the quiz and choose again.");
      }
    }
    if (!codingTask || question.coding_task) {
      const answerRows = await transaction.get(options.where("question_id", "==", questionId));
      const correctOption = answerRows.docs.find((doc) => doc.get("is_correct") === true);
      correctId = Number(correctOption?.id);
      if (!Number.isSafeInteger(correctId) || !view.options.some((item) => item.id === correctId)) {
        throw new HttpsError("failed-precondition", "This question needs a valid answer key.");
      }
      if (!codingTask) isCorrect = optionId === correctId;
      optionExplanations = Object.fromEntries(answerRows.docs
        .filter((doc) => typeof doc.get("explanation") === "string" && doc.get("explanation").trim())
        .map((doc) => [doc.id, doc.get("explanation")]));
    }

    const current = summary.data() ?? {};
    const pending = await readReviewIds(transaction, profileRef, summary);
    if (isCorrect) pending.delete(questionId);
    else pending.add(questionId);
    const firstCorrect = isCorrect && !solved.exists;
    const earned = firstCorrect ? (question.xp_reward ?? 50) : 0;
    const streak = current.last_active_date === today
      ? Math.max(1, current.streak_days ?? 0)
      : current.last_active_date === yesterday ? (current.streak_days ?? 0) + 1 : 1;
    const cutoff = malaysiaDay(now - 6 * dayMs);
    const dailyXp = Object.fromEntries(
      Object.entries(current.daily_xp ?? {}).filter(([date]) => date >= cutoff),
    );
    dailyXp[today] = (dailyXp[today] ?? 0) + earned;
    const totalXp = (current.xp ?? 0) + earned;
    const moduleStats = current.module_stats ?? {};
    const moduleKey = String(view.module_id);
    const moduleStat = moduleStats[moduleKey] ?? { attempts: 0, correct: 0 };
    moduleStats[moduleKey] = {
      attempts: moduleStat.attempts + 1,
      correct: moduleStat.correct + Number(isCorrect),
    };

    const result = {
      is_correct: isCorrect, xp_earned: earned, already_solved: solved.exists,
      total_xp: totalXp, streak_days: streak, correct_option_id: correctId,
      explanation: codingTask?.explanation ?? question.explanation ?? "",
      option_explanations: optionExplanations,
      wrong_snippet: codingTask ? null : question.wrong_snippet ?? null,
      correct_snippet: codingTask ? null : question.correct_snippet ?? null,
      ...(codingTask ? { submitted_code: codeAnswer, correct_code: codingTask.answers[0] } : {}),
    };
    transaction.create(attemptRef, {
      question_id: questionId, selected_option_id: optionId,
      ...(codingTask ? { code_answer: codeAnswer } : {}),
      time_spent_seconds: timeSpent, attempted_at: FieldValue.serverTimestamp(),
      question_code: view.question_code, module_id: view.module_id, module_title: view.module_title,
      difficulty: view.difficulty, is_correct: isCorrect, xp_earned: earned, result,
    });
    if (firstCorrect) transaction.create(solvedRef, { question_id: questionId });
    transaction.set(statsRef, {
      review_ids: [...pending],
      xp: totalXp, streak_days: streak, last_active_date: today, daily_xp: dailyXp,
      best_streak: Math.max(current.best_streak ?? 0, streak),
      attempts: (current.attempts ?? 0) + 1,
      correct: (current.correct ?? 0) + Number(isCorrect),
      exercises_done: (current.exercises_done ?? 0) + Number(firstCorrect),
      module_stats: moduleStats,
    });
    return result;
  });
}

function isTeacher(snapshot) {
  return snapshot.exists && snapshot.get("enabled") !== false;
}

function requireTeacher(snapshot) {
  if (!isTeacher(snapshot)) {
    throw new HttpsError("permission-denied", "This account does not have teacher access.");
  }
}

async function allocateStudentCode(transaction) {
  const sequence = db.collection("metadata").doc("student_sequence");
  const counter = await transaction.get(sequence);
  let next = counter.get("last_id") ?? 0;
  let code;
  let taken;
  do {
    code = `CC-${String(++next).padStart(6, "0")}`;
    taken = await transaction.get(users.where("student_code", "==", code).limit(1));
  } while (!taken.empty);
  transaction.set(sequence, { last_id: next });
  return code;
}

async function registerStudent(uid, data) {
  const fields = {
    full_name: inputText(data.full_name, "full name", 120),
    class_form: inputText(data.class_form, "class/form", 80),
    school_name: inputText(data.school_name, "school name", 120),
  };
  return db.runTransaction(async (transaction) => {
    const ref = users.doc(uid);
    const [account, deleted, role] = await transaction.getAll(ref, deletedAccounts.doc(uid), admins.doc(uid));
    if (deleted.exists || isTeacher(role)) {
      throw new HttpsError("permission-denied", "This account cannot register as a student.");
    }
    // The same Firebase account can retry after a lost response.
    if (account.exists) return;
    const studentCode = await allocateStudentCode(transaction);
    transaction.create(ref, { ...fields, student_code: studentCode });
  });
}

async function ensureStudentCode(user) {
  if (user.get("student_code")?.trim()) return user.get("student_code");
  return db.runTransaction(async (transaction) => {
    const [latest, role] = await transaction.getAll(user.ref, admins.doc(user.id));
    requireProfile(latest);
    if (role.exists || latest.get("student_code")?.trim()) return latest.get("student_code") ?? null;
    const code = await allocateStudentCode(transaction);
    transaction.update(user.ref, { student_code: code });
    return code;
  });
}

async function initializeTeacher(uid) {
  await db.runTransaction(async (transaction) => {
    const ref = users.doc(uid);
    const [account, role] = await transaction.getAll(ref, admins.doc(uid));
    requireTeacher(role);
    if (account.exists) return;
    transaction.create(ref, {
      full_name: role.get("display_name") || "Teacher",
      school_name: role.get("school_name") || defaultSchool,
      class_form: role.get("class_form") || "",
    });
  });
}

async function leaderboardRows(period) {
  const [summaries, roles] = await Promise.all([stats.get(), admins.select().get()]);
  const adminIds = new Set(roles.docs.map((doc) => doc.id));
  const cutoff = malaysiaDay(Date.now() - 6 * dayMs);
  return summaries.docs.filter((doc) => !adminIds.has(doc.id)).map((doc) => {
    const value = doc.data();
    const total = value.xp ?? 0;
    const xp = period === "all" ? total : Object.entries(value.daily_xp ?? {})
      .reduce((sum, [date, dayXp]) => sum + (date >= cutoff ? dayXp : 0), 0);
    return { uid: doc.id, xp, total };
  }).sort((a, b) => b.xp - a.xp || b.total - a.total || a.uid.localeCompare(b.uid));
}

async function leaderboard(uid, period) {
  const rows = (await leaderboardRows(period)).slice(0, 20);
  if (rows.length === 0) return [];

  const profiles = await db.getAll(
    ...rows.map((row) => users.doc(row.uid)), { fieldMask: ["full_name"] },
  );
  const names = new Map(profiles.map((profile) => [profile.id, profile.get("full_name")]));
  return rows.map((row, index) => {
    const name = names.get(row.uid);
    const fullName = typeof name === "string" ? name.trim() : "";
    return {
      rank: index + 1, is_me: row.uid === uid, full_name: fullName || "Student", xp: row.xp,
    };
  });
}

async function profile(uid, email) {
  const ref = users.doc(uid);
  const [user, summary, recent, role, ranking] = await Promise.all([
    ref.get(), stats.doc(uid).get(),
    ref.collection("attempts").orderBy("attempted_at", "desc").limit(10).get(),
    admins.doc(uid).get(), leaderboardRows("all"),
  ]);
  const info = requireProfile(user);
  const studentCode = role.exists ? info.student_code : await ensureStudentCode(user);
  const value = summary.data() ?? {};
  const rank = ranking.findIndex((entry) => entry.uid === uid) + 1;
  const yesterday = malaysiaDay(Date.now() - dayMs);
  return {
    user: {
      ...info, student_code: studentCode ?? null, firebase_uid: uid, email,
      role: isTeacher(role) ? "admin" : "student",
      xp: value.xp ?? 0,
      streak_days: value.last_active_date >= yesterday ? value.streak_days : 0,
      best_streak: value.best_streak ?? 0, rank: rank || null,
    },
    stats: {
      exercises_done: value.exercises_done ?? 0,
      accuracy: accuracy(value.correct ?? 0, value.attempts ?? 0),
    },
    recent_activity: recent.docs.map(attemptSummary),
    review_ids: await reviewIdsForProfile(ref, summary),
    badges: [],
  };
}

async function updateProfile(uid, data) {
  const next = {
    full_name: inputText(data.full_name, "full name", 120),
  };
  if (data.remove_picture === true) {
    next.profile_picture = FieldValue.delete();
  } else if (typeof data.profile_picture === "string") {
    const image = data.profile_picture;
    if (image.length > 700000 ||
        !/^(?:avatar:[1-4]|data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*)$/.test(image)) {
      throw new HttpsError("invalid-argument", "Choose a smaller image or a preset avatar.");
    }
    next.profile_picture = image;
  }
  const ref = users.doc(uid);
  await db.runTransaction(async (transaction) => {
    requireProfile(await transaction.get(ref));
    transaction.update(ref, next);
  });
}

function attemptSummary(doc) {
  return {
    question_code: doc.get("question_code"), module_title: doc.get("module_title"),
    difficulty: doc.get("difficulty"), is_correct: doc.get("is_correct"),
    xp_earned: doc.get("xp_earned"),
    attempted_at: doc.get("attempted_at").toDate().toISOString(),
  };
}

function rosterValue(value) {
  return typeof value === "string"
    ? value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase()
    : "";
}

function rosterMatches(teacher, student) {
  const school = rosterValue(teacher.get("school_name"));
  const classroom = rosterValue(teacher.get("class_form"));
  return Boolean(school && classroom &&
    school === rosterValue(student.get("school_name") ?? defaultSchool) &&
    classroom === rosterValue(student.get("class_form")));
}

function requireStudentInRoster(teacher, student, targetRole) {
  requireTeacher(teacher);
  if (!student.exists || targetRole.exists || !rosterMatches(teacher, student)) {
    throw new HttpsError("permission-denied", "This student is not in your assigned class.");
  }
}

function studentDetails(doc, summary) {
  return {
    uid: doc.id, full_name: doc.get("full_name") ?? "Student",
    class_form: doc.get("class_form") ?? "", school_name: doc.get("school_name") ?? defaultSchool,
    student_code: doc.get("student_code") ?? "",
    xp: summary.xp ?? 0, streak_days: summary.streak_days ?? 0,
    exercises_done: summary.exercises_done ?? 0,
    accuracy: accuracy(summary.correct ?? 0, summary.attempts ?? 0),
    last_active_date: summary.last_active_date ?? null,
  };
}

function targetStudentId(data) {
  const uid = inputText(data.student_uid, "student account", 128);
  if (uid.includes("/")) throw new HttpsError("invalid-argument", "Invalid student account.");
  return uid;
}

async function getStudent(teacherId, data) {
  const uid = targetStudentId(data);
  const ref = users.doc(uid);
  return db.runTransaction(async (transaction) => {
    const [teacher, student, role, summary] = await transaction.getAll(
      admins.doc(teacherId), ref, admins.doc(uid), stats.doc(uid),
    );
    requireStudentInRoster(teacher, student, role);
    const recent = await transaction.get(ref.collection("attempts").orderBy("attempted_at", "desc").limit(10));
    return { ...studentDetails(student, summary.data() ?? {}), recent_activity: recent.docs.map(attemptSummary) };
  });
}

async function getStudentAnalytics(teacherId, data) {
  const uid = targetStudentId(data);
  const ref = users.doc(uid);
  return db.runTransaction(async (transaction) => {
    const [teacher, student, role, summary] = await transaction.getAll(
      admins.doc(teacherId), ref, admins.doc(uid), stats.doc(uid),
    );
    requireStudentInRoster(teacher, student, role);

    const [moduleRows, questionRows, solvedRows, attemptRows] = await Promise.all([
      transaction.get(modules.select("title", "slug")),
      transaction.get(quiz.select("module_id", "difficulty", "question_code", "prompt")),
      transaction.get(ref.collection("solved").select()),
      transaction.get(ref.collection("attempts").select(
        "question_id", "question_code", "module_id", "module_title",
        "difficulty", "is_correct", "attempted_at",
      )),
    ]);
    const report = studentAnalytics(moduleRows.docs, questionRows.docs, solvedRows.docs, attemptRows.docs);
    return { student: studentDetails(student, summary.data() ?? {}), ...report };
  });
}

function studentAnalytics(moduleDocs, questionDocs, solvedDocs, attemptDocs) {
  const modules = new Map(moduleDocs.map((doc) => {
    const id = Number(doc.id);
    return [id, {
      id, title: doc.get("title"), slug: doc.get("slug"),
      levels: new Map(levels.map((difficulty) => [
        difficulty, { difficulty, available: 0, solved: 0, attempts: 0, correct: 0 },
      ])),
    }];
  }));
  const moduleIdsByTitle = new Map([...modules.values()].map((module) => [module.title, module.id]));
  const questions = new Map(questionDocs.map((doc) => [doc.id, doc.data()]));
  const solved = new Set(solvedDocs.map((doc) => doc.id));
  for (const [id, question] of questions) {
    const level = modules.get(question.module_id)?.levels.get(question.difficulty);
    if (!level) continue;
    level.available++;
    if (solved.has(id)) level.solved++;
  }

  const exercises = new Map();
  for (const doc of attemptDocs) {
    const attempt = doc.data();
    const question = questions.get(String(attempt.question_id));
    // Older attempts recorded the module title in place of its ID.
    const moduleId = attempt.module_id ?? moduleIdsByTitle.get(attempt.module_title) ??
      question?.module_id ?? null;
    const difficulty = attempt.difficulty ?? question?.difficulty ?? "";
    const module = modules.get(moduleId);
    const level = module?.levels.get(difficulty);
    const correct = attempt.is_correct === true || attempt.is_correct === 1;
    if (level) {
      level.attempts++;
      level.correct += Number(correct);
    }

    const code = attempt.question_code ?? question?.question_code ?? "";
    const key = JSON.stringify([
      attempt.question_id ?? (code || doc.id), moduleId ?? attempt.module_title ?? "", difficulty,
    ]);
    const timestamp = attempt.attempted_at?.toDate?.().toISOString() ?? null;
    const row = exercises.get(key) ?? {
      question_code: code, module_id: moduleId, difficulty,
      module_title: module?.title ?? attempt.module_title ?? "",
      prompt: question?.module_id === moduleId && question?.difficulty === difficulty
        ? question.prompt ?? "" : "",
      attempts: 0, correct: 0, last_attempted_at: timestamp, last_correct: correct,
    };
    row.attempts++;
    row.correct += Number(correct);
    if (timestamp && (!row.last_attempted_at || timestamp > row.last_attempted_at)) {
      row.last_attempted_at = timestamp;
      row.last_correct = correct;
      row.question_code = code;
    }
    exercises.set(key, row);
  }

  return {
    modules: [...modules.values()].sort((a, b) => a.id - b.id)
      .map((module) => ({ ...module, levels: [...module.levels.values()] })),
    exercises: [...exercises.values()].sort((a, b) =>
      (b.last_attempted_at ?? "").localeCompare(a.last_attempted_at ?? "") ||
      a.question_code.localeCompare(b.question_code)),
  };
}

async function updateStudent(teacherId, data) {
  const uid = targetStudentId(data);
  const fields = {
    full_name: inputText(data.full_name, "full name", 120),
    class_form: inputText(data.class_form, "class/form", 80),
    school_name: inputText(data.school_name, "school name", 120),
  };
  await db.runTransaction(async (transaction) => {
    const ref = users.doc(uid);
    const [teacher, student, role] = await transaction.getAll(admins.doc(teacherId), ref, admins.doc(uid));
    requireStudentInRoster(teacher, student, role);
    transaction.update(ref, fields);
  });
  return {};
}

async function adminDashboard(teacher) {
  const [moduleRows, publicRows, userRows, summaries, roles] = await Promise.all([
    modules.get(), quiz.get(),
    users.select("full_name", "class_form", "school_name", "student_code").get(),
    stats.get(), admins.select().get(),
  ]);
  const byUser = new Map(summaries.docs.map((doc) => [doc.id, doc.data()]));
  const adminIds = new Set(roles.docs.map((doc) => doc.id));
  const roster = userRows.docs.filter((doc) => !adminIds.has(doc.id) && rosterMatches(teacher, doc));
  const today = malaysiaDay(Date.now());
  let correct = 0;
  let attempts = 0;
  const byModule = new Map();
  for (const student of roster) {
    const summary = byUser.get(student.id) ?? {};
    correct += summary.correct ?? 0;
    attempts += summary.attempts ?? 0;
    for (const [id, stats] of Object.entries(summary.module_stats ?? {})) {
      const total = byModule.get(id) ?? { attempts: 0, correct: 0 };
      total.attempts += stats.attempts;
      total.correct += stats.correct;
      byModule.set(id, total);
    }
  }
  const students = roster.map((doc) => studentDetails(doc, byUser.get(doc.id) ?? {}))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
  return {
    classroom: {
      class_form: teacher.get("class_form") ?? "",
      school_name: teacher.get("school_name") ?? "",
    },
    overview: {
      total_students: students.length, total_questions: publicRows.size,
      avg_accuracy: accuracy(correct, attempts),
      active_today: students.filter((student) => student.last_active_date === today).length,
    },
    module_performance: moduleRows.docs.map((doc) => {
      const count = byModule.get(doc.id) ?? { attempts: 0, correct: 0 };
      return {
        id: Number(doc.id), title: doc.get("title"), slug: doc.get("slug"),
        attempts: count.attempts, accuracy: accuracy(count.correct, count.attempts),
      };
    }),
    questions: publicRows.docs.map((doc) => ({
      id: Number(doc.id), question_code: doc.get("question_code"),
      module_title: doc.get("module_title"), difficulty: doc.get("difficulty"),
      xp_reward: doc.get("xp_reward"), prompt: doc.get("prompt"),
    })).sort((a, b) => b.id - a.id),
    students,
  };
}

async function questionForEdit(uid, data) {
  const id = positiveInteger(data.question_id, "question ID");
  return db.runTransaction(async (transaction) => {
    const [teacher, view, key] = await transaction.getAll(admins.doc(uid), quiz.doc(String(id)), questions.doc(String(id)));
    requireTeacher(teacher);
    if (!view.exists || !key.exists) throw new HttpsError("not-found", "Question not found.");
    const answers = await transaction.get(options.where("question_id", "==", id));
    const byId = new Map(answers.docs.map((option) => [option.id, option.data()]));
    const task = codingTaskFor(id, view.data(), key.data());
    return {
      ...view.data(), ...key.data(), id,
      coding_task: task ? { ...publicCodingTask(task), answers: task.answers } : null,
      ...(task ? { prompt: task.prompt, explanation: task.explanation } : {}),
      revision: view.get("revision") ?? 0,
      options: view.get("options").map((option) => {
        const answer = byId.get(String(option.id));
        return {
          option_text: option.option_text,
          is_correct: answer?.is_correct === true,
          explanation: answer?.explanation ?? (answer?.is_correct ? key.get("explanation") ?? "" : ""),
        };
      }),
    };
  });
}

function draftAnswers(task, solution) {
  if (/[\r\n]/.test(solution)) {
    throw new HttpsError("invalid-argument", "Enter one line for the coding solution.");
  }
  return matchesCodingAnswer(task, solution) ? task.answers : [solution];
}

async function saveQuestion(uid, data, questionId) {
  const moduleId = positiveInteger(data.module_id, "module ID");
  if (!levels.includes(data.difficulty)) {
    throw new HttpsError("invalid-argument", "Choose a valid difficulty.");
  }
  if (!Array.isArray(data.options) || data.options.length < 2 || data.options.length > 6) {
    throw new HttpsError("invalid-argument", "Add between two and six options.");
  }
  const answerOptions = data.options.map((option) => ({
    option_text: inputText(option?.option_text, "option", 500),
    is_correct: option?.is_correct === true,
    explanation: option?.explanation === undefined
      ? null
      : inputText(option.explanation, "option explanation", 2000),
  }));
  if (answerOptions.filter((option) => option.is_correct).length !== 1) {
    throw new HttpsError("invalid-argument", "Select exactly one correct answer.");
  }
  const display = {
    question_code: inputText(data.question_code, "question code", 40),
    module_id: moduleId, difficulty: data.difficulty,
    xp_reward: [50, 100, 200][levels.indexOf(data.difficulty)],
    prompt: inputText(data.prompt, "prompt", 5000),
    pseudocode: inputText(data.pseudocode, "pseudocode", 5000, false),
    hint_text: inputText(data.hint_text, "hint", 1000, false) || null,
  };
  const privateFields = {
    explanation: inputText(data.explanation, "explanation", 5000, false) ||
      answerOptions.find((option) => option.is_correct).explanation || "",
    wrong_snippet: inputText(data.wrong_snippet, "wrong snippet", 5000, false) || null,
    correct_snippet: inputText(data.correct_snippet, "correct snippet", 5000, false) || null,
  };
  const sequence = db.collection("metadata").doc("question_sequence");
  await db.runTransaction(async (transaction) => {
    const [teacher, module, counter] = await transaction.getAll(admins.doc(uid), modules.doc(String(moduleId)), sequence);
    requireTeacher(teacher);
    if (!module.exists) throw new HttpsError("not-found", "Module not found.");
    const allocated = Math.max(Date.now(), (counter.get("last_id") ?? 0) + 1);
    const id = questionId ?? allocated;
    const existingRef = quiz.doc(String(id));
    const duplicate = await transaction.get(quiz.where("question_code", "==", display.question_code).limit(2));
    if (duplicate.docs.some((doc) => doc.id !== String(questionId))) {
      throw new HttpsError("already-exists", "That question code already exists.");
    }
    let revision = 0;
    let oldOptions = [];
    const nextDisplay = { ...display };
    if (questionId != null) {
      const previous = await transaction.get(existingRef);
      if (!previous.exists) throw new HttpsError("not-found", "Question not found.");
      revision = previous.get("revision") ?? 0;
      if (data.expected_revision !== revision) {
        throw new HttpsError("aborted", "This question changed. Close the editor and reopen it.");
      }
      if (previous.get("difficulty") === display.difficulty) {
        nextDisplay.xp_reward = previous.get("xp_reward") ?? display.xp_reward;
      }
      // Editing an existing coding exercise must keep its editable line.
      const original = await transaction.get(questions.doc(String(id)));
      const task = codingTaskFor(id, previous.data(), original.data());
      if (task && display.difficulty === "Advanced") {
        if (previous.get("question_code") !== display.question_code ||
            previous.get("module_id") !== moduleId) {
          throw new HttpsError("invalid-argument", "Keep the original module and question code for a coding exercise.");
        }
        const solution = answerOptions.find((option) => option.is_correct).option_text;
        privateFields.coding_task = {
          language: task.language, lines: task.lines,
          answers: draftAnswers(task, solution),
        };
      }
      oldOptions = (await transaction.get(options.where("question_id", "==", id))).docs;
    }
    const publicOptions = answerOptions.map((option, index) => ({
      id: allocated * 10 + index + 1, option_text: option.option_text,
    }));
    transaction.set(sequence, { last_id: allocated });
    const publicData = {
      ...nextDisplay, module_title: module.get("title"), module_slug: module.get("slug"),
      options: publicOptions,
      revision: revision + 1,
    };
    const privateData = { ...nextDisplay, ...privateFields };
    const privateRef = questions.doc(String(id));
    if (questionId == null) {
      transaction.create(privateRef, privateData);
      transaction.create(existingRef, publicData);
    } else {
      transaction.set(privateRef, privateData);
      transaction.set(existingRef, publicData);
      for (const option of oldOptions) transaction.delete(option.ref);
    }
    for (const [index, option] of answerOptions.entries()) {
      const previousOption = oldOptions.find((document) =>
        document.get("option_text") === option.option_text &&
        document.get("is_correct") === option.is_correct
      );
      transaction.create(options.doc(String(publicOptions[index].id)), {
        ...option, question_id: id,
        explanation: option.explanation ?? previousOption?.get("explanation") ?? null,
      });
    }
  });
}

async function deleteQuestion(uid, data) {
  const id = positiveInteger(data.question_id, "question ID");
  await db.runTransaction(async (transaction) => {
    requireTeacher(await transaction.get(admins.doc(uid)));
    const answerRows = await transaction.get(options.where("question_id", "==", id));
    transaction.delete(quiz.doc(String(id)));
    transaction.delete(questions.doc(String(id)));
    for (const option of answerRows.docs) transaction.delete(option.ref);
  });
}

async function handleRequest(request) {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Please sign in.");
  const { action, ...data } = request.data ?? {};
  if (action === "registerStudent") {
    await registerStudent(uid, data);
    return profile(uid, request.auth.token.email ?? "");
  }
  if (action === "teacherSession") {
    await initializeTeacher(uid);
    return profile(uid, request.auth.token.email ?? "");
  }
  if (action === "submitAttempt") return submitAttempt(uid, data);
  if (action === "getCodingTasks") return getCodingTasks(uid, data);
  if (action === "profile") return profile(uid, request.auth.token.email ?? "");
  if (action === "leaderboard") return { leaderboard: await leaderboard(uid, data.period) };
  if (action === "prepareAccountDeletion") {
    if (!Number.isFinite(request.auth.token.auth_time) ||
        Date.now() / 1000 - request.auth.token.auth_time > 300) {
      throw new HttpsError("failed-precondition", "Confirm your current password again.");
    }
    return {};
  }
  if (action === "updateProfile") {
    await updateProfile(uid, data);
    return profile(uid, request.auth.token.email ?? "");
  }
  if (action === "studentDetails") return getStudent(uid, data);
  if (action === "studentAnalytics") return getStudentAnalytics(uid, data);
  if (action === "updateStudent") return updateStudent(uid, data);
  if (action === "questionForEdit") return questionForEdit(uid, data);
  if (action === "previewCode") {
    const answer = inputText(data.code_answer, "code line", 500);
    const solution = inputText(data.solution, "solution", 500);
    const original = await questionForEdit(uid, data);
    const task = original.coding_task;
    if (!task) throw new HttpsError("failed-precondition", "Reopen the coding question.");
    const answers = draftAnswers(task, solution);
    return { is_correct: matchesCodingAnswer({ ...task, answers }, answer) };
  }
  if (action === "adminDashboard") {
    const teacher = await admins.doc(uid).get();
    requireTeacher(teacher);
    return adminDashboard(teacher);
  }
  if (action === "createQuestion") {
    await saveQuestion(uid, data, null);
    return {};
  }
  if (action === "editQuestion") {
    await saveQuestion(uid, data, positiveInteger(data.question_id, "question ID"));
    return {};
  }
  if (action === "deleteQuestion") {
    await deleteQuestion(uid, data);
    return {};
  }
  throw new HttpsError("invalid-argument", "Unknown CodeClinic action.");
}

async function cleanupAccount(uid) {
  const profile = users.doc(uid);
    const batch = db.batch();
    batch.set(deletedAccounts.doc(uid), { deleted_at: FieldValue.serverTimestamp() });
    batch.delete(profile);
    batch.delete(stats.doc(uid));
    batch.delete(admins.doc(uid));
    await batch.commit();
    await db.recursiveDelete(profile);
  }

module.exports = { handleRequest, cleanupAccount };
