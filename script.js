// Elforium Gym - Version 1.8

var workouts = {};
var currentWorkout = "A";
var currentExerciseIndex = 0;
var profiles = [];
var savedPrograms = [];
var currentProfileId = "";
var currentProgramId = "elforium-family-program";
var tvModeEnabled = false;
var restTimerInterval = null;
var restTimeRemaining = 0;
var selectedHistoryExerciseId = "";

var STORAGE_KEYS = {
    users: "elforium-gym-users",
    programs: "elforium-gym-programs",
    activeUser: "elforium-gym-active-user",
    history: "elforium-gym-training-history",
    weights: "elforium-gym-exercise-weights",
    activeSession: "elforium-gym-active-session"
};

function readStorage(key, fallback) {
    try {
        var value = window.localStorage.getItem(key);
        return value ? JSON.parse(value) : fallback;
    } catch (error) {
        return fallback;
    }
}

function writeStorage(key, value) {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        document.getElementById("status-message").textContent = "Kunde inte spara lokalt. Kontrollera webbläsarens lagringsutrymme.";
        return false;
    }
}

function readTextStorage(key, fallback) {
    try {
        return window.localStorage.getItem(key) || fallback;
    } catch (error) {
        return fallback;
    }
}

function createId(prefix) {
    return prefix + "-" + new Date().getTime().toString(36) + "-" + Math.floor(Math.random() * 1000000000).toString(36);
}

function loadWorkoutPlan() {
    var request = new XMLHttpRequest();
    document.getElementById("status-message").textContent = "Laddar träningsprogram...";
    request.open("GET", "workout-plan.md", true);
    request.onreadystatechange = function () {
        if (request.readyState === 4) {
            if (request.status === 200) {
                parseWorkoutPlan(request.responseText);
                initializeProfiles();
                showWorkout(currentWorkout);
            } else {
                document.getElementById("status-message").textContent = "Kunde inte ladda träningsprogrammet.";
            }
        }
    };
    request.send();
}

function parseWorkoutPlan(markdown) {
    var lines = markdown.split(/\r?\n/);
    var workout = null;
    var exercise = null;
    workouts = {};

    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        var workoutMatch = line.match(/^## Pass ([ABC])\s*[–-]\s*(.+)$/);

        if (workoutMatch) {
            workout = {
                id: "elforium-family-program-workout-" + workoutMatch[1].toLowerCase(),
                code: workoutMatch[1],
                title: workoutMatch[2],
                exercises: []
            };
            workouts[workout.code] = workout;
            exercise = null;
            continue;
        }

        if (line.indexOf("## ") === 0) {
            workout = null;
            exercise = null;
            continue;
        }

        var exerciseMatch = line.match(/^### ([ABC])(\d+)\s*[–-]\s*(.+)$/);
        if (exerciseMatch && workout) {
            exercise = {
                id: "elforium-exercise-" + exerciseMatch[1].toLowerCase() + exerciseMatch[2],
                code: exerciseMatch[1] + exerciseMatch[2],
                name: exerciseMatch[3],
                properties: {}
            };
            workout.exercises.push(exercise);
            continue;
        }

        if (exercise && line.indexOf("- ") === 0) {
            var separator = line.indexOf(":");
            if (separator !== -1) {
                var key = line.substring(2, separator).trim();
                exercise.properties[key] = line.substring(separator + 1).trim();
            }
        }
    }
}

function initializeProfiles() {
    profiles = readStorage(STORAGE_KEYS.users, []);
    savedPrograms = readStorage(STORAGE_KEYS.programs, []);
    if (!profiles || !profiles.length) {
        profiles = [{ id: createId("user"), name: "Standardprofil", programId: "elforium-family-program" }];
        writeStorage(STORAGE_KEYS.users, profiles);
    }

    currentProfileId = readTextStorage(STORAGE_KEYS.activeUser, profiles[0].id);
    if (!findProfile(currentProfileId)) {
        currentProfileId = profiles[0].id;
    }
    renderProfileSelect();
    selectProfile(currentProfileId, false);

    document.getElementById("profile-select").onchange = function () {
        selectProfile(this.value, true);
    };
    document.getElementById("add-profile-button").onclick = addProfile;
    document.getElementById("cancel-profile-button").onclick = closeProfileEditor;
    document.getElementById("save-profile-button").onclick = saveProfile;
    document.getElementById("program-select").onchange = assignProgram;
    document.getElementById("create-program-button").onclick = openProgramEditor;
    document.getElementById("cancel-program-button").onclick = closeProgramEditor;
    document.getElementById("save-program-button").onclick = saveProgram;
    document.getElementById("tv-mode-button").onclick = toggleTvMode;
    document.getElementById("fullscreen-button").onclick = toggleFullscreen;
    document.getElementById("history-toggle-button").onclick = toggleHistoryPanel;
    document.getElementById("history-exercise-select").onchange = function () {
        selectedHistoryExerciseId = this.value;
        renderHistoryPanel();
    };
    document.getElementById("start-rest-button").onclick = startRestTimer;
    document.getElementById("stop-rest-button").onclick = stopRestTimer;
    document.getElementById("finish-session-button").onclick = finishWorkoutSession;
    document.addEventListener("keydown", handleKeyboardNavigation);
}

function findProfile(profileId) {
    for (var i = 0; i < profiles.length; i++) {
        if (profiles[i].id === profileId) {
            return profiles[i];
        }
    }
    return null;
}

function renderProfileSelect() {
    var select = document.getElementById("profile-select");
    select.innerHTML = "";
    for (var i = 0; i < profiles.length; i++) {
        var option = document.createElement("option");
        option.value = profiles[i].id;
        option.textContent = profiles[i].name;
        select.appendChild(option);
    }
    select.value = currentProfileId;
}

function selectProfile(profileId, resetWorkout) {
    var profile = findProfile(profileId);
    if (!profile) {
        return;
    }
    currentProfileId = profile.id;
    currentProgramId = profile.programId || "elforium-family-program";
    if (!findProgram(currentProgramId)) {
        currentProgramId = "elforium-family-program";
    }
    try {
        window.localStorage.setItem(STORAGE_KEYS.activeUser, currentProfileId);
    } catch (error) {
        // Continue with the selected profile for this page session.
    }
    document.getElementById("profile-select").value = currentProfileId;
    renderProgramSelect();
    if (resetWorkout) {
        showWorkout("A");
    }
}

function addProfile() {
    document.getElementById("profile-name").value = "";
    document.getElementById("profile-editor").hidden = false;
    document.getElementById("profile-name").focus();
}

function closeProfileEditor() {
    document.getElementById("profile-editor").hidden = true;
}

function saveProfile() {
    var name = document.getElementById("profile-name").value.replace(/^\s+|\s+$/g, "");
    if (!name) {
        document.getElementById("profile-name").focus();
        return;
    }
    var profile = {
        id: createId("user"),
        name: name.replace(/^\s+|\s+$/g, "").substring(0, 40),
        programId: "elforium-family-program"
    };
    profiles.push(profile);
    writeStorage(STORAGE_KEYS.users, profiles);
    renderProfileSelect();
    selectProfile(profile.id, true);
    closeProfileEditor();
}

function findProgram(programId) {
    if (programId === "elforium-family-program") {
        return { id: programId, name: "Familjens grundprogram", workoutExercises: null };
    }
    for (var i = 0; i < savedPrograms.length; i++) {
        if (savedPrograms[i].id === programId) {
            return savedPrograms[i];
        }
    }
    return null;
}

function renderProgramSelect() {
    var select = document.getElementById("program-select");
    select.innerHTML = "";
    var base = document.createElement("option");
    base.value = "elforium-family-program";
    base.textContent = "Familjens grundprogram";
    select.appendChild(base);
    for (var i = 0; i < savedPrograms.length; i++) {
        var option = document.createElement("option");
        option.value = savedPrograms[i].id;
        option.textContent = savedPrograms[i].name;
        select.appendChild(option);
    }
    select.value = findProgram(currentProgramId) ? currentProgramId : "elforium-family-program";
}

function assignProgram() {
    currentProgramId = document.getElementById("program-select").value;
    var profile = findProfile(currentProfileId);
    if (profile) {
        profile.programId = currentProgramId;
        writeStorage(STORAGE_KEYS.users, profiles);
    }
    showWorkout("A");
}

function openProgramEditor() {
    var existingProgram = findProgram(currentProgramId);
    document.getElementById("program-name").value = existingProgram.name + " (kopia)";
    var options = document.getElementById("program-exercise-options");
    options.innerHTML = "";
    for (var code in workouts) {
        if (!workouts.hasOwnProperty(code)) {
            continue;
        }
        var group = document.createElement("fieldset");
        var legend = document.createElement("legend");
        legend.textContent = "Pass " + code + " – " + workouts[code].title;
        group.appendChild(legend);
        for (var i = 0; i < workouts[code].exercises.length; i++) {
            var exercise = workouts[code].exercises[i];
            var label = document.createElement("label");
            label.className = "program-exercise-option";
            var checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.value = exercise.id;
            checkbox.checked = !existingProgram.workoutExercises || !existingProgram.workoutExercises[code] || existingProgram.workoutExercises[code].indexOf(exercise.id) !== -1;
            label.appendChild(checkbox);
            label.appendChild(document.createTextNode(" " + exercise.code + " – " + exercise.name));
            group.appendChild(label);
        }
        options.appendChild(group);
    }
    document.getElementById("program-editor").hidden = false;
    document.getElementById("program-name").focus();
}

function closeProgramEditor() {
    document.getElementById("program-editor").hidden = true;
}

function saveProgram() {
    var name = document.getElementById("program-name").value.replace(/^\s+|\s+$/g, "");
    if (!name) {
        document.getElementById("program-name").focus();
        return;
    }
    var selectedIds = document.querySelectorAll("#program-exercise-options input:checked");
    var workoutExercises = { A: [], B: [], C: [] };
    for (var i = 0; i < selectedIds.length; i++) {
        var id = selectedIds[i].value;
        for (var code in workouts) {
            if (!workouts.hasOwnProperty(code)) {
                continue;
            }
            for (var j = 0; j < workouts[code].exercises.length; j++) {
                if (workouts[code].exercises[j].id === id) {
                    workoutExercises[code].push(id);
                }
            }
        }
    }
    if (!workoutExercises.A.length && !workoutExercises.B.length && !workoutExercises.C.length) {
        document.getElementById("status-message").textContent = "Välj minst en övning till programmet.";
        return;
    }
    var program = { id: createId("program"), name: name.substring(0, 60), workoutExercises: workoutExercises };
    savedPrograms.push(program);
    if (!writeStorage(STORAGE_KEYS.programs, savedPrograms)) {
        savedPrograms.pop();
        return;
    }
    currentProgramId = program.id;
    var profile = findProfile(currentProfileId);
    if (profile) {
        profile.programId = program.id;
        writeStorage(STORAGE_KEYS.users, profiles);
    }
    renderProgramSelect();
    closeProgramEditor();
    showWorkout("A");
}

function getVisibleExercises(workout) {
    var program = findProgram(currentProgramId);
    if (!program || !program.workoutExercises) {
        return workout.exercises;
    }
    var ids = program.workoutExercises[workout.code] || [];
    var visible = [];
    for (var i = 0; i < workout.exercises.length; i++) {
        if (ids.indexOf(workout.exercises[i].id) !== -1) {
            visible.push(workout.exercises[i]);
        }
    }
    return visible;
}

function showWorkout(workoutId) {
    currentWorkout = workoutId;
    var workout = workouts[workoutId];
    if (!workout) {
        return;
    }
    var visibleExercises = getVisibleExercises(workout);
    document.getElementById("workout-title").textContent = "Pass " + workout.code + " – " + workout.title;
    document.getElementById("workout-description").textContent = visibleExercises.length + " övningar · Välj en övning för instruktioner";
    document.getElementById("status-message").textContent = visibleExercises.length ? "" : "Inga övningar valda i det här passet.";
    document.getElementById("exercise-list").hidden = false;
    document.getElementById("exercise-detail").hidden = true;
    document.getElementById("history-panel").hidden = true;
    document.getElementById("history-toggle-button").setAttribute("aria-pressed", "false");
    document.getElementById("history-toggle-button").textContent = "Historik";
    stopRestTimer();
    updateNavigation(workoutId);

    var exerciseList = document.getElementById("exercise-list");
    exerciseList.innerHTML = "";
    for (var i = 0; i < visibleExercises.length; i++) {
        exerciseList.appendChild(createExerciseCard(visibleExercises[i], i));
    }
    updateWorkoutButtons();
}

function updateWorkoutButtons() {
    var codes = ["A", "B", "C"];
    for (var i = 0; i < codes.length; i++) {
        var button = document.getElementById("button-" + codes[i].toLowerCase());
        button.hidden = !getVisibleExercises(workouts[codes[i]]).length;
    }
}

function updateNavigation(workoutId) {
    var codes = ["A", "B", "C"];
    for (var i = 0; i < codes.length; i++) {
        var button = document.getElementById("button-" + codes[i].toLowerCase());
        var isActive = codes[i] === workoutId;
        button.className = isActive ? "active" : "";
        button.setAttribute("aria-pressed", isActive ? "true" : "false");
    }
}

function createExerciseCard(exercise, index) {
    var properties = exercise.properties;
    var card = document.createElement("button");
    card.type = "button";
    card.className = "exercise-card";
    card.setAttribute("aria-label", exercise.name + ", " + exercise.code + ", öppna instruktioner");
    card.onclick = function () { showExercise(index); };

    if (properties["Bild"]) {
        var image = document.createElement("img");
        image.className = "exercise-thumbnail";
        image.src = properties["Bild"];
        image.alt = "";
        card.appendChild(image);
    }
    var content = document.createElement("span");
    content.className = "exercise-card-content";
    var id = document.createElement("span");
    id.className = "exercise-id";
    id.textContent = exercise.code;
    content.appendChild(id);
    var title = document.createElement("span");
    title.className = "exercise-title";
    title.textContent = exercise.name;
    content.appendChild(title);
    var repetitions = properties["Repetitioner"] || properties["Tid"] || "";
    appendText(content, "exercise-meta", (properties["Set"] || "") + " set × " + repetitions);
    card.appendChild(content);
    return card;
}

function getCurrentExercises() {
    return getVisibleExercises(workouts[currentWorkout]);
}

function showExercise(index) {
    var workout = workouts[currentWorkout];
    var visibleExercises = getCurrentExercises();
    if (!workout || index < 0 || index >= visibleExercises.length) {
        return;
    }
    currentExerciseIndex = index;
    var exercise = visibleExercises[index];
    var properties = exercise.properties;
    stopRestTimer();
    var detail = document.getElementById("detail-content");
    detail.innerHTML = "";

    var heading = document.createElement("h3");
    heading.className = "detail-title";
    heading.textContent = exercise.code + " – " + exercise.name;
    detail.appendChild(heading);
    if (properties["Bild"]) {
        var image = document.createElement("img");
        image.className = "exercise-detail-image";
        image.src = properties["Bild"];
        image.alt = "Illustration av " + exercise.name;
        image.onerror = function () { this.hidden = true; };
        detail.appendChild(image);
    }
    var repetitions = properties["Repetitioner"] || properties["Tid"] || "";
    appendText(detail, "exercise-meta detail-meta", (properties["Set"] || "") + " set × " + repetitions);
    appendDetailField(detail, "Muskelgrupper", properties["Muskelgrupp"]);
    appendDetailField(detail, "Vilotid", properties["Vila"]);
    appendDetailField(detail, "Instruktion", properties["Instruktion"]);
    appendDetailField(detail, "Tekniktips", properties["Teknik"]);
    renderExerciseSets(exercise);
    renderRestTimerLabel(properties["Vila"]);

    document.getElementById("workout-title").textContent = "Pass " + workout.code + " – " + workout.title;
    document.getElementById("workout-description").textContent = "Övning " + (index + 1) + " av " + visibleExercises.length;
    document.getElementById("exercise-list").hidden = true;
    document.getElementById("exercise-detail").hidden = false;
    document.getElementById("detail-position").textContent = (index + 1) + " / " + visibleExercises.length;
    document.getElementById("previous-button").disabled = index === 0;
    document.getElementById("next-button").disabled = index === visibleExercises.length - 1;
    window.scrollTo(0, 0);
}

function appendDetailField(parent, label, value) {
    if (!value) {
        return;
    }
    var section = document.createElement("section");
    section.className = "detail-section";
    var heading = document.createElement("h4");
    heading.textContent = label;
    section.appendChild(heading);
    var text = document.createElement("p");
    text.textContent = value;
    section.appendChild(text);
    parent.appendChild(section);
}

function showAdjacentExercise(direction) {
    showExercise(currentExerciseIndex + direction);
}

function getUserStorageKey(baseKey) {
    return baseKey + "-" + currentProfileId;
}

function getActiveSessionKey() {
    return getUserStorageKey(STORAGE_KEYS.activeSession) + "-" + currentProgramId + "-" + currentWorkout;
}

function getActiveSession(createIfMissing) {
    var session = readStorage(getActiveSessionKey(), null);
    if (session || !createIfMissing) {
        return session;
    }
    return {
        id: createId("session"),
        userId: currentProfileId,
        programId: currentProgramId,
        workoutId: currentWorkout,
        startedAt: new Date().toISOString(),
        sets: {}
    };
}

function renderExerciseSets(exercise) {
    var container = document.getElementById("exercise-sets");
    container.innerHTML = "";
    var setCount = parseInt(exercise.properties["Set"], 10) || 1;
    var session = getActiveSession(false);
    var savedSets = session && session.sets[exercise.id] ? session.sets[exercise.id] : [];
    var savedWeights = readStorage(getUserStorageKey(STORAGE_KEYS.weights), {});
    var repsHint = exercise.properties["Repetitioner"] || exercise.properties["Tid"] || "";
    var repsLabel = exercise.properties["Tid"] ? "Sekunder" : "Repetitioner";

    for (var i = 0; i < setCount; i++) {
        var savedSet = savedSets[i] || {};
        var row = document.createElement("div");
        row.className = "set-row";

        var completeLabel = document.createElement("label");
        completeLabel.className = "set-complete-label";
        var complete = document.createElement("input");
        complete.type = "checkbox";
        complete.className = "set-complete-input";
        complete.checked = !!savedSet.completed;
        complete.setAttribute("aria-label", "Markera set " + (i + 1) + " som klart");
        completeLabel.appendChild(complete);
        completeLabel.appendChild(document.createTextNode(" Set " + (i + 1) + " klart"));

        var repsField = createSetInput(repsLabel, repsHint, savedSet.reps || "");
        var weightField = createSetInput("Vikt (kg)", "till exempel 20", savedSet.weight || savedWeights[exercise.id] || "");
        row.appendChild(completeLabel);
        row.appendChild(repsField.wrapper);
        row.appendChild(weightField.wrapper);
        container.appendChild(row);

        (function (setNumber, completionInput, repetitionInput, weightInput) {
            var save = function () {
                saveExerciseSet(exercise, setNumber, repetitionInput.value, weightInput.value, completionInput.checked);
            };
            completionInput.onchange = function () {
                save();
                if (completionInput.checked) {
                    startRestTimer();
                }
            };
            repetitionInput.onchange = save;
            weightInput.onchange = save;
        })(i, complete, repsField.input, weightField.input);
    }
}

function createSetInput(labelText, placeholder, value) {
    var wrapper = document.createElement("label");
    wrapper.className = "set-input-label";
    wrapper.appendChild(document.createTextNode(labelText));
    var input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.step = labelText === "Vikt (kg)" ? "0.5" : "1";
    input.placeholder = placeholder;
    input.value = value;
    input.className = "set-value-input";
    wrapper.appendChild(input);
    return { wrapper: wrapper, input: input };
}

function saveExerciseSet(exercise, setIndex, reps, weight, completed) {
    var session = getActiveSession(true);
    if (!session.sets[exercise.id]) {
        session.sets[exercise.id] = [];
    }
    session.sets[exercise.id][setIndex] = {
        setNumber: setIndex + 1,
        reps: reps,
        weight: weight,
        completed: completed
    };
    writeStorage(getActiveSessionKey(), session);

    if (weight !== "") {
        var savedWeights = readStorage(getUserStorageKey(STORAGE_KEYS.weights), {});
        savedWeights[exercise.id] = weight;
        writeStorage(getUserStorageKey(STORAGE_KEYS.weights), savedWeights);
    }
    updateExerciseHistory(session, exercise);
}

function updateExerciseHistory(session, exercise) {
    var history = readStorage(getUserStorageKey(STORAGE_KEYS.history), []);
    var existingIndex = -1;
    for (var i = 0; i < history.length; i++) {
        if (history[i].sessionId === session.id && history[i].exerciseId === exercise.id) {
            existingIndex = i;
            break;
        }
    }
    var sets = session.sets[exercise.id] || [];
    var completedSets = [];
    for (var j = 0; j < sets.length; j++) {
        if (sets[j] && sets[j].completed) {
            completedSets.push(sets[j]);
        }
    }
    if (!completedSets.length) {
        if (existingIndex !== -1) {
            history.splice(existingIndex, 1);
            writeStorage(getUserStorageKey(STORAGE_KEYS.history), history);
        }
        return;
    }
    var entry = {
        sessionId: session.id,
        userId: currentProfileId,
        programId: session.programId,
        workoutId: session.workoutId,
        exerciseId: exercise.id,
        exerciseCode: exercise.code,
        exerciseName: exercise.name,
        date: session.startedAt,
        sets: completedSets
    };
    if (existingIndex === -1) {
        history.push(entry);
    } else {
        history[existingIndex] = entry;
    }
    writeStorage(getUserStorageKey(STORAGE_KEYS.history), history);
}

function finishWorkoutSession() {
    stopRestTimer();
    var sessionKey = getActiveSessionKey();
    var session = readStorage(sessionKey, null);
    var completedCount = 0;
    if (session) {
        for (var exerciseId in session.sets) {
            if (session.sets.hasOwnProperty(exerciseId)) {
                for (var i = 0; i < session.sets[exerciseId].length; i++) {
                    if (session.sets[exerciseId][i] && session.sets[exerciseId][i].completed) {
                        completedCount++;
                    }
                }
            }
        }
    }
    if (!completedCount) {
        document.getElementById("status-message").textContent = "Markera minst ett set innan du avslutar passet.";
        return;
    }
    try {
        window.localStorage.removeItem(sessionKey);
    } catch (error) {
        // Completed sets are already stored in the exercise history.
    }
    document.getElementById("status-message").textContent = "Passet är sparat i din träningshistorik.";
    showExercise(currentExerciseIndex);
}

function parseRestSeconds(restText) {
    var match = (restText || "").match(/\d+/);
    return match ? parseInt(match[0], 10) : 60;
}

function renderRestTimerLabel(restText) {
    var seconds = parseRestSeconds(restText);
    document.getElementById("rest-timer-status").textContent = "Vila enligt programmet: " + seconds + " sekunder";
    document.getElementById("start-rest-button").textContent = "Starta vilan (" + seconds + " s)";
    document.getElementById("stop-rest-button").disabled = true;
}

function startRestTimer() {
    if (restTimerInterval) {
        window.clearInterval(restTimerInterval);
        restTimerInterval = null;
    }
    var exercise = getCurrentExercises()[currentExerciseIndex];
    var seconds = exercise ? parseRestSeconds(exercise.properties["Vila"]) : 60;
    restTimeRemaining = seconds;
    document.getElementById("stop-rest-button").disabled = false;
    updateRestTimerDisplay();
    restTimerInterval = window.setInterval(function () {
        restTimeRemaining--;
        if (restTimeRemaining <= 0) {
            window.clearInterval(restTimerInterval);
            restTimerInterval = null;
            restTimeRemaining = 0;
            document.getElementById("rest-timer-status").textContent = "Vilan är slut – redo för nästa set.";
            document.getElementById("stop-rest-button").disabled = true;
            return;
        }
        updateRestTimerDisplay();
    }, 1000);
}

function updateRestTimerDisplay() {
    var minutes = Math.floor(restTimeRemaining / 60);
    var seconds = restTimeRemaining % 60;
    var display = (minutes < 10 ? "0" : "") + minutes + ":" + (seconds < 10 ? "0" : "") + seconds;
    document.getElementById("rest-timer-status").textContent = "Vila kvar: " + display;
}

function stopRestTimer() {
    if (restTimerInterval) {
        window.clearInterval(restTimerInterval);
        restTimerInterval = null;
    }
    restTimeRemaining = 0;
    var status = document.getElementById("rest-timer-status");
    var button = document.getElementById("stop-rest-button");
    if (status) {
        status.textContent = "Redo";
    }
    if (button) {
        button.disabled = true;
    }
}

function toggleHistoryPanel() {
    var panel = document.getElementById("history-panel");
    if (panel.hidden) {
        stopRestTimer();
        document.getElementById("exercise-list").hidden = true;
        document.getElementById("exercise-detail").hidden = true;
        panel.hidden = false;
        document.getElementById("workout-title").textContent = "Träningshistorik";
        document.getElementById("workout-description").textContent = "Din personliga utveckling";
        document.getElementById("history-toggle-button").setAttribute("aria-pressed", "true");
        document.getElementById("history-toggle-button").textContent = "Tillbaka till passet";
        renderHistoryPanel();
    } else {
        showWorkout(currentWorkout);
    }
}

function renderHistoryPanel() {
    var history = readStorage(getUserStorageKey(STORAGE_KEYS.history), []);
    var historyIds = {};
    for (var i = 0; i < history.length; i++) {
        historyIds[history[i].exerciseId] = true;
    }
    var select = document.getElementById("history-exercise-select");
    select.innerHTML = "";
    var exerciseIds = [];
    for (var code in workouts) {
        if (!workouts.hasOwnProperty(code)) {
            continue;
        }
        for (var j = 0; j < workouts[code].exercises.length; j++) {
            var exercise = workouts[code].exercises[j];
            if (historyIds[exercise.id]) {
                exerciseIds.push(exercise);
                var option = document.createElement("option");
                option.value = exercise.id;
                option.textContent = exercise.code + " – " + exercise.name;
                select.appendChild(option);
            }
        }
    }
    var content = document.getElementById("history-content");
    content.innerHTML = "";
    if (!exerciseIds.length) {
        selectedHistoryExerciseId = "";
        content.textContent = "Här visas historiken när du har markerat och sparat genomförda set.";
        select.hidden = true;
        return;
    }
    select.hidden = false;
    var selectionExists = false;
    for (var k = 0; k < exerciseIds.length; k++) {
        if (exerciseIds[k].id === selectedHistoryExerciseId) {
            selectionExists = true;
        }
    }
    if (!selectionExists) {
        selectedHistoryExerciseId = exerciseIds[0].id;
    }
    select.value = selectedHistoryExerciseId;

    var selectedExercise = null;
    for (var n = 0; n < exerciseIds.length; n++) {
        if (exerciseIds[n].id === selectedHistoryExerciseId) {
            selectedExercise = exerciseIds[n];
            break;
        }
    }
    if (!selectedExercise) {
        return;
    }
    var selectedHistory = [];
    for (var m = 0; m < history.length; m++) {
        if (history[m].exerciseId === selectedHistoryExerciseId) {
            selectedHistory.push(history[m]);
        }
    }
    selectedHistory.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
    renderHistoryChart(content, selectedExercise, selectedHistory);
    renderHistoryEntries(content, selectedHistory);
}

function createSvgElement(tagName, attributes) {
    var element = document.createElementNS("http://www.w3.org/2000/svg", tagName);
    for (var key in attributes) {
        if (attributes.hasOwnProperty(key)) {
            element.setAttribute(key, attributes[key]);
        }
    }
    return element;
}

function renderHistoryChart(parent, exercise, entries) {
    var weightedEntries = [];
    var maxWeight = 0;
    for (var i = 0; i < entries.length; i++) {
        var bestWeight = null;
        for (var j = 0; j < entries[i].sets.length; j++) {
            var weight = parseFloat(entries[i].sets[j].weight);
            if (!isNaN(weight) && (bestWeight === null || weight > bestWeight)) {
                bestWeight = weight;
            }
        }
        if (bestWeight !== null) {
            weightedEntries.push({ date: entries[i].date, weight: bestWeight });
            maxWeight = Math.max(maxWeight, bestWeight);
        }
    }
    var heading = document.createElement("h3");
    heading.textContent = exercise.code + " – " + exercise.name;
    parent.appendChild(heading);
    if (!weightedEntries.length) {
        var noWeights = document.createElement("p");
        noWeights.textContent = "Pass sparade: " + entries.length + ". Fyll i vikt för att se viktutvecklingen i diagrammet.";
        parent.appendChild(noWeights);
        return;
    }
    var caption = document.createElement("p");
    caption.className = "chart-caption";
    caption.textContent = "Högsta registrerade setvikt per träningspass (kg)";
    parent.appendChild(caption);

    var width = 720;
    var height = 280;
    var left = 60;
    var right = 20;
    var top = 20;
    var bottom = 52;
    var graphWidth = width - left - right;
    var graphHeight = height - top - bottom;
    var maxValue = maxWeight || 1;
    var svg = createSvgElement("svg", { viewBox: "0 0 " + width + " " + height, role: "img", "aria-label": "Viktutveckling för " + exercise.name, class: "history-chart" });
    svg.appendChild(createSvgElement("line", { x1: left, y1: top, x2: left, y2: height - bottom, class: "chart-axis" }));
    svg.appendChild(createSvgElement("line", { x1: left, y1: height - bottom, x2: width - right, y2: height - bottom, class: "chart-axis" }));
    var points = [];
    for (var p = 0; p < weightedEntries.length; p++) {
        var x = weightedEntries.length === 1 ? left + graphWidth / 2 : left + (graphWidth * p / (weightedEntries.length - 1));
        var y = top + graphHeight - (weightedEntries[p].weight / maxValue) * graphHeight;
        points.push(x + "," + y);
    }
    if (points.length > 1) {
        svg.appendChild(createSvgElement("polyline", { points: points.join(" "), class: "chart-line" }));
    }
    for (var q = 0; q < weightedEntries.length; q++) {
        var pointX = weightedEntries.length === 1 ? left + graphWidth / 2 : left + (graphWidth * q / (weightedEntries.length - 1));
        var pointY = top + graphHeight - (weightedEntries[q].weight / maxValue) * graphHeight;
        svg.appendChild(createSvgElement("circle", { cx: pointX, cy: pointY, r: 6, class: "chart-point" }));
        var valueText = createSvgElement("text", { x: pointX, y: pointY - 10, "text-anchor": "middle", class: "chart-value" });
        valueText.textContent = weightedEntries[q].weight + " kg";
        svg.appendChild(valueText);
        var dateText = createSvgElement("text", { x: pointX, y: height - bottom + 22, "text-anchor": "middle", class: "chart-date" });
        dateText.textContent = formatHistoryDate(weightedEntries[q].date);
        svg.appendChild(dateText);
    }
    parent.appendChild(svg);
}

function renderHistoryEntries(parent, entries) {
    var heading = document.createElement("h3");
    heading.textContent = "Registrerade pass";
    parent.appendChild(heading);
    var list = document.createElement("ul");
    list.className = "history-entry-list";
    for (var i = entries.length - 1; i >= 0; i--) {
        var item = document.createElement("li");
        var totalReps = 0;
        var weights = [];
        for (var j = 0; j < entries[i].sets.length; j++) {
            totalReps += parseInt(entries[i].sets[j].reps, 10) || 0;
            if (entries[i].sets[j].weight !== "") {
                weights.push(entries[i].sets[j].weight + " kg");
            }
        }
        item.textContent = formatHistoryDate(entries[i].date) + " · " + entries[i].sets.length + " set · " + (totalReps ? totalReps + " reps/sekunder · " : "") + (weights.length ? weights.join(", ") : "ingen vikt registrerad");
        list.appendChild(item);
    }
    parent.appendChild(list);
}

function formatHistoryDate(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) {
        return value.substring(0, 10);
    }
    var month = date.getMonth() + 1;
    var day = date.getDate();
    return date.getFullYear() + "-" + (month < 10 ? "0" : "") + month + "-" + (day < 10 ? "0" : "") + day;
}

function appendText(parent, className, text) {
    if (!text) {
        return;
    }
    var element = document.createElement("span");
    element.className = className;
    element.textContent = text;
    parent.appendChild(element);
}

function toggleTvMode() {
    tvModeEnabled = !tvModeEnabled;
    document.body.className = tvModeEnabled ? "tv-mode" : "";
    document.getElementById("tv-mode-button").setAttribute("aria-pressed", tvModeEnabled ? "true" : "false");
    document.getElementById("tv-mode-button").textContent = tvModeEnabled ? "Avsluta TV-läge" : "TV-läge";
}

function toggleFullscreen() {
    var root = document.documentElement;
    var isFullscreen = document.fullscreenElement || document.webkitFullscreenElement;
    if (isFullscreen) {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
        }
        return;
    }
    if (!tvModeEnabled) {
        toggleTvMode();
    }
    var request = root.requestFullscreen || root.webkitRequestFullscreen || root.webkitRequestFullScreen;
    if (request) {
        request.call(root);
    }
}

function handleKeyboardNavigation(event) {
    var key = event.key || event.keyCode;
    if (event.target.tagName === "INPUT" || event.target.tagName === "SELECT" || event.target.tagName === "TEXTAREA") {
        return;
    }
    if (key === "f" || key === "F" || key === 70) {
        if (event.target.tagName !== "INPUT" && event.target.tagName !== "SELECT") {
            toggleFullscreen();
        }
        return;
    }
    if (!tvModeEnabled) {
        return;
    }
    if (key === "Escape" || key === 27) {
        if (!document.getElementById("exercise-detail").hidden) {
            showWorkout(currentWorkout);
        } else {
            toggleTvMode();
        }
        return;
    }
    if (!document.getElementById("exercise-detail").hidden) {
        if (key === "ArrowLeft" || key === 37) {
            event.preventDefault();
            showAdjacentExercise(-1);
        } else if (key === "ArrowRight" || key === 39) {
            event.preventDefault();
            showAdjacentExercise(1);
        }
        return;
    }
    var cards = document.querySelectorAll(".exercise-card");
    if (!cards.length) {
        return;
    }
    var activeIndex = -1;
    for (var i = 0; i < cards.length; i++) {
        if (cards[i] === document.activeElement) {
            activeIndex = i;
        }
    }
    var nextIndex = activeIndex === -1 ? 0 : activeIndex;
    if (activeIndex !== -1) {
        if (key === "ArrowRight" || key === 39) {
            nextIndex = Math.min(cards.length - 1, activeIndex + 1);
        } else if (key === "ArrowLeft" || key === 37) {
            nextIndex = Math.max(0, activeIndex - 1);
        } else if (key === "ArrowDown" || key === 40) {
            nextIndex = Math.min(cards.length - 1, activeIndex + 3);
        } else if (key === "ArrowUp" || key === 38) {
            nextIndex = Math.max(0, activeIndex - 3);
        }
    }
    if (nextIndex !== activeIndex || activeIndex === -1) {
        event.preventDefault();
        cards[nextIndex].focus();
    }
}

document.addEventListener("fullscreenchange", updateFullscreenButton);
document.addEventListener("webkitfullscreenchange", updateFullscreenButton);

function updateFullscreenButton() {
    var isFullscreen = document.fullscreenElement || document.webkitFullscreenElement;
    document.getElementById("fullscreen-button").textContent = isFullscreen ? "Avsluta helskärm" : "Helskärm";
}

loadWorkoutPlan();
