// Elforium Gym - Version 1.9

var workouts = {};
var currentWorkout = "A";
var currentExerciseIndex = 0;
var profiles = [];
var savedPrograms = [];
var currentProfileId = "";
var currentProgramId = "elforium-family-program";
var currentDisplayMode = "normal";
var tvModeEnabled = false;
var localClockInterval = null;
var globalTimerInterval = null;
var globalTimerElapsedSeconds = 0;
var globalTimerStartedAt = 0;
var passElapsedSeconds = 0;
var passStartedAt = 0;
var globalTimerRunning = false;
var globalTimerStatus = "Redo";
var selectedHistoryExerciseId = "";
var currentExerciseSide = "";

var GLOBAL_TIMER_LIMIT_SECONDS = 180;
var WORKOUT_CODES = ["A", "B", "C", "50+", "Cardio"];
var CARDIO_WEEKDAYS = ["Mån", "Tis", "Ons", "Tor", "Fre", "Lör", "Sön"];
var CARDIO_WEEKDAY_NAMES = ["måndag", "tisdag", "onsdag", "torsdag", "fredag", "lördag", "söndag"];
var PASS_50_WEEK_TARGET = 2;

var STORAGE_KEYS = {
    users: "elforium-gym-users",
    programs: "elforium-gym-programs",
    activeUser: "elforium-gym-active-user",
    displayMode: "elforium-gym-display-mode",
    workout: "elforium-gym-active-workout",
    completions: "elforium-gym-workout-completions",
    cardioDays: "elforium-gym-cardio-days",
    pass50Days: "elforium-gym-pass-50-plus-days",
    history: "elforium-gym-training-history",
    weights: "elforium-gym-exercise-weights",
    durations: "elforium-gym-exercise-durations"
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

function writeTextStorage(key, value) {
    try {
        window.localStorage.setItem(key, value);
        return true;
    } catch (error) {
        return false;
    }
}

function createId(prefix) {
    return prefix + "-" + new Date().getTime().toString(36) + "-" + Math.floor(Math.random() * 1000000000).toString(36);
}

function loadWorkoutPlan() {
    var request = new XMLHttpRequest();
    document.getElementById("status-message").textContent = "Laddar träningsprogram...";
    request.open("GET", "workout-plan.md?v=1.9.3", true);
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
    var exerciseDefinitions = {};
    workouts = {};

    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        var workoutMatch = line.match(/^## Pass (A|B|C|Cardio|50\+)\s*[–-]\s*(.+)$/);

        if (workoutMatch) {
            workout = {
                id: "elforium-family-program-workout-" + workoutMatch[1].toLowerCase().replace("+", "plus"),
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

        var exerciseMatch = line.match(/^### (A|B|C|Cardio|50\+)(\d+)\s*[–-]\s*(.+)$/);
        if (exerciseMatch && workout) {
            var exerciseCode = exerciseMatch[1] + exerciseMatch[2];
            exercise = {
                id: "elforium-exercise-" + exerciseCode.toLowerCase().replace("+", "plus"),
                code: exerciseCode,
                name: exerciseMatch[3],
                properties: {}
            };
            workout.exercises.push(exercise);
            if (exerciseMatch[1] !== "50+") {
                exerciseDefinitions[exercise.code] = exercise;
            }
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

    for (var workoutCode in workouts) {
        if (!workouts.hasOwnProperty(workoutCode)) {
            continue;
        }
        for (var exerciseIndex = 0; exerciseIndex < workouts[workoutCode].exercises.length; exerciseIndex++) {
            var workoutExercise = workouts[workoutCode].exercises[exerciseIndex];
            var referenceCode = workoutExercise.properties["Återanvänd"];
            var sourceExercise = exerciseDefinitions[referenceCode];
            if (!sourceExercise) {
                continue;
            }
            var mergedProperties = {};
            var sourceProperty;
            for (sourceProperty in sourceExercise.properties) {
                if (sourceExercise.properties.hasOwnProperty(sourceProperty)) {
                    mergedProperties[sourceProperty] = sourceExercise.properties[sourceProperty];
                }
            }
            for (sourceProperty in workoutExercise.properties) {
                if (workoutExercise.properties.hasOwnProperty(sourceProperty) && sourceProperty !== "Återanvänd") {
                    mergedProperties[sourceProperty] = workoutExercise.properties[sourceProperty];
                }
            }
            workoutExercise.id = sourceExercise.id;
            workoutExercise.properties = mergedProperties;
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
    var savedDisplayMode = readTextStorage(STORAGE_KEYS.displayMode, "normal");
    setDisplayMode(savedDisplayMode === "tv" || savedDisplayMode === "fullscreen" ? savedDisplayMode : "normal", false);

    document.getElementById("menu-toggle-button").onclick = toggleAppMenu;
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
    document.getElementById("history-toggle-button").onclick = function () {
        toggleHistoryPanel();
        closeAppMenu();
    };
    document.getElementById("manage-toggle-button").onclick = toggleManagementPanel;
    document.getElementById("delete-profile-button").onclick = deleteProfile;
    document.getElementById("delete-program-button").onclick = deleteProgram;
    document.getElementById("delete-program-select").onchange = function () {
        document.getElementById("program-replacement-select").value = "";
        renderManagementControls();
    };
    document.getElementById("program-replacement-select").onchange = updateProgramDeleteButton;
    document.getElementById("history-exercise-select").onchange = function () {
        selectedHistoryExerciseId = this.value;
        renderHistoryPanel();
    };
    document.getElementById("global-timer-toggle").onclick = toggleGlobalTimer;
    document.getElementById("global-timer-reset").onclick = resetGlobalTimer;
    var completionCodes = ["A", "B", "C"];
    for (var i = 0; i < completionCodes.length; i++) {
        (function (code) {
            document.getElementById("completion-" + code.toLowerCase()).onchange = function () {
                setWorkoutCompletion(code, this.checked);
            };
        }(completionCodes[i]));
    }
    document.addEventListener("keydown", handleKeyboardNavigation);
    window.addEventListener("focus", function () {
        renderCardioWeekTracker();
        renderPass50WeekTracker();
    });
    if (!localClockInterval) {
        renderLocalClock();
        localClockInterval = window.setInterval(renderLocalClock, 1000);
    }
    window.setInterval(refreshWeeklyTrackers, 60000);
    renderGlobalTimer();
    renderWorkoutCompletionControls();
    renderManagementControls();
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
    currentWorkout = getProfileStartingWorkout();
    try {
        window.localStorage.setItem(STORAGE_KEYS.activeUser, currentProfileId);
    } catch (error) {
        // Continue with the selected profile for this page session.
    }
    document.getElementById("profile-select").value = currentProfileId;
    renderProgramSelect();
    updateActiveContext();
    renderWorkoutCompletionControls();
    renderCardioWeekTracker();
    renderPass50WeekTracker();
    if (resetWorkout) {
        showWorkout(currentWorkout);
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
    renderManagementControls();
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

function renderManagementControls() {
    var profileSelect = document.getElementById("delete-profile-select");
    var previousProfileId = profileSelect.value || currentProfileId;
    profileSelect.innerHTML = "";
    for (var i = 0; i < profiles.length; i++) {
        var profileOption = document.createElement("option");
        profileOption.value = profiles[i].id;
        profileOption.textContent = profiles[i].name;
        profileSelect.appendChild(profileOption);
    }
    if (findProfile(previousProfileId)) {
        profileSelect.value = previousProfileId;
    } else if (profiles.length) {
        profileSelect.value = profiles[0].id;
    }
    document.getElementById("delete-profile-button").disabled = profiles.length <= 1;
    document.getElementById("delete-profile-note").textContent = profiles.length <= 1
        ? "Minst en användare måste finnas kvar."
        : "Vikter, planktider, historik och passmarkeringar raderas också.";

    var programSelect = document.getElementById("delete-program-select");
    var previousProgramId = programSelect.value || currentProgramId;
    programSelect.innerHTML = "";
    if (!savedPrograms.length) {
        var emptyOption = document.createElement("option");
        emptyOption.value = "";
        emptyOption.textContent = "Inga egna program";
        emptyOption.disabled = true;
        programSelect.appendChild(emptyOption);
    } else {
        for (var j = 0; j < savedPrograms.length; j++) {
            var programOption = document.createElement("option");
            programOption.value = savedPrograms[j].id;
            programOption.textContent = savedPrograms[j].name;
            programSelect.appendChild(programOption);
        }
        if (findProgram(previousProgramId) && previousProgramId !== "elforium-family-program") {
            programSelect.value = previousProgramId;
        } else if (currentProgramId !== "elforium-family-program" && findProgram(currentProgramId)) {
            programSelect.value = currentProgramId;
        } else {
            programSelect.value = savedPrograms[0].id;
        }
    }

    renderProgramDeleteImpact();
}

function renderProgramDeleteImpact() {
    var programId = document.getElementById("delete-program-select").value;
    var program = findProgram(programId);
    var replacementControls = document.getElementById("program-replacement-controls");
    var replacementSelect = document.getElementById("program-replacement-select");
    var impact = document.getElementById("delete-program-impact");
    var deleteButton = document.getElementById("delete-program-button");
    var affectedProfiles = [];

    for (var i = 0; i < profiles.length; i++) {
        if (profiles[i].programId === programId) {
            affectedProfiles.push(profiles[i]);
        }
    }

    replacementSelect.innerHTML = "";
    if (!program) {
        replacementControls.hidden = true;
        impact.textContent = programId ? "Familjens grundprogram kan inte tas bort." : "Det finns inga egna program att ta bort.";
        deleteButton.disabled = true;
        return;
    }

    if (affectedProfiles.length) {
        replacementControls.hidden = false;
        var placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = "Välj ersättningsprogram…";
        replacementSelect.appendChild(placeholder);

        var baseProgram = document.createElement("option");
        baseProgram.value = "elforium-family-program";
        baseProgram.textContent = "Familjens grundprogram";
        replacementSelect.appendChild(baseProgram);
        for (var j = 0; j < savedPrograms.length; j++) {
            if (savedPrograms[j].id !== programId) {
                var replacementOption = document.createElement("option");
                replacementOption.value = savedPrograms[j].id;
                replacementOption.textContent = savedPrograms[j].name;
                replacementSelect.appendChild(replacementOption);
            }
        }
        impact.textContent = "Används av: " + getProfileNames(affectedProfiles) + ". Välj ett ersättningsprogram. Vikter och historik behålls.";
    } else {
        replacementControls.hidden = true;
        impact.textContent = "Ingen användare använder programmet.";
    }
    updateProgramDeleteButton();
}

function getProfileNames(profileList) {
    var names = [];
    for (var i = 0; i < profileList.length; i++) {
        names.push(profileList[i].name);
    }
    return names.join(", ");
}

function updateProgramDeleteButton() {
    var programId = document.getElementById("delete-program-select").value;
    var replacementId = document.getElementById("program-replacement-select").value;
    var hasAssignments = false;
    for (var i = 0; i < profiles.length; i++) {
        if (profiles[i].programId === programId) {
            hasAssignments = true;
        }
    }
    document.getElementById("delete-program-button").disabled = !findProgram(programId) || (hasAssignments && (!replacementId || replacementId === programId));
}

function toggleManagementPanel() {
    var panel = document.getElementById("management-panel");
    var button = document.getElementById("manage-toggle-button");
    var shouldOpen = panel.hidden;
    panel.hidden = !shouldOpen;
    button.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
}

function deleteProfile() {
    if (profiles.length <= 1) {
        document.getElementById("status-message").textContent = "Minst en användare måste finnas kvar.";
        return;
    }
    var profileId = document.getElementById("delete-profile-select").value;
    var profile = findProfile(profileId);
    if (!profile) {
        return;
    }
    var program = findProgram(profile.programId);
    var confirmation = "Ta bort användaren \"" + profile.name + "\"?\n\nAnvändarens vikter, planktider, träningshistorik och passmarkeringar, även Cardio- och Pass 50+-veckorna, raderas också.";
    if (program) {
        confirmation += "\n\nProgrammet \"" + program.name + "\" finns kvar.";
    }
    if (!window.confirm(confirmation)) {
        return;
    }

    var remainingProfiles = [];
    for (var i = 0; i < profiles.length; i++) {
        if (profiles[i].id !== profileId) {
            remainingProfiles.push(profiles[i]);
        }
    }
    if (!writeStorage(STORAGE_KEYS.users, remainingProfiles)) {
        return;
    }
    profiles = remainingProfiles;
    var dataRemoved = removeProfileStorage(profileId);
    renderProfileSelect();
    if (currentProfileId === profileId) {
        selectProfile(profiles[0].id, true);
    } else {
        updateActiveContext();
    }
    renderManagementControls();
    document.getElementById("status-message").textContent = dataRemoved
        ? "Användaren \"" + profile.name + "\" och dess träningsdata har tagits bort."
        : "Användaren har tagits bort, men webbläsaren kunde inte radera all sparad träningsdata.";
}

function removeProfileStorage(profileId) {
    var keys = [
        STORAGE_KEYS.weights + "-" + profileId,
        STORAGE_KEYS.history + "-" + profileId,
        STORAGE_KEYS.workout + "-" + profileId,
        STORAGE_KEYS.completions + "-" + profileId,
        STORAGE_KEYS.cardioDays + "-" + profileId,
        STORAGE_KEYS.pass50Days + "-" + profileId,
        STORAGE_KEYS.durations + "-" + profileId
    ];
    try {
        for (var i = 0; i < keys.length; i++) {
            window.localStorage.removeItem(keys[i]);
        }
        return true;
    } catch (error) {
        return false;
    }
}

function deleteProgram() {
    var programId = document.getElementById("delete-program-select").value;
    var program = findProgram(programId);
    if (!program || programId === "elforium-family-program") {
        return;
    }
    var affectedProfiles = [];
    var activeProfileUsesDeletedProgram = false;
    for (var i = 0; i < profiles.length; i++) {
        if (profiles[i].programId === programId) {
            affectedProfiles.push(profiles[i]);
            if (profiles[i].id === currentProfileId) {
                activeProfileUsesDeletedProgram = true;
            }
        }
    }

    var replacementId = "";
    var replacement = null;
    if (affectedProfiles.length) {
        replacementId = document.getElementById("program-replacement-select").value;
        replacement = findProgram(replacementId);
        if (!replacement || replacementId === programId) {
            document.getElementById("status-message").textContent = "Välj ett ersättningsprogram för de användare som använder programmet.";
            return;
        }
    }

    var confirmation = "Ta bort programmet \"" + program.name + "\"?";
    if (affectedProfiles.length) {
        confirmation += "\n\n" + getProfileNames(affectedProfiles) + " byter till \"" + replacement.name + "\". Deras vikter och historik behålls.";
    } else {
        confirmation += "\n\nIngen användare använder programmet.";
    }
    if (!window.confirm(confirmation)) {
        return;
    }

    var nextProfiles = [];
    for (var j = 0; j < profiles.length; j++) {
        var nextProfile = {
            id: profiles[j].id,
            name: profiles[j].name,
            programId: profiles[j].programId
        };
        if (nextProfile.programId === programId) {
            nextProfile.programId = replacementId;
        }
        nextProfiles.push(nextProfile);
    }
    var nextPrograms = [];
    for (var k = 0; k < savedPrograms.length; k++) {
        if (savedPrograms[k].id !== programId) {
            nextPrograms.push(savedPrograms[k]);
        }
    }

    if (affectedProfiles.length && !writeStorage(STORAGE_KEYS.users, nextProfiles)) {
        return;
    }
    if (!writeStorage(STORAGE_KEYS.programs, nextPrograms)) {
        if (affectedProfiles.length) {
            profiles = nextProfiles;
            renderProfileSelect();
            if (activeProfileUsesDeletedProgram) {
                currentProgramId = replacementId;
                renderProgramSelect();
                updateActiveContext();
                showWorkout(getProfileStartingWorkout());
            }
        }
        renderManagementControls();
        renderWorkoutCompletionControls();
        document.getElementById("status-message").textContent = affectedProfiles.length
            ? "Användarna har bytt till ersättningsprogrammet, men programmet kunde inte tas bort."
            : "Programmet kunde inte tas bort.";
        return;
    }

    profiles = nextProfiles;
    savedPrograms = nextPrograms;
    if (activeProfileUsesDeletedProgram) {
        currentProgramId = replacementId;
    }
    renderProfileSelect();
    renderProgramSelect();
    updateActiveContext();
    renderManagementControls();
    renderWorkoutCompletionControls();
    if (activeProfileUsesDeletedProgram) {
        showWorkout(getProfileStartingWorkout());
    }
    document.getElementById("status-message").textContent = affectedProfiles.length
        ? "Programmet \"" + program.name + "\" har tagits bort. " + getProfileNames(affectedProfiles) + " använder nu \"" + replacement.name + "\"."
        : "Programmet \"" + program.name + "\" har tagits bort.";
}

function assignProgram() {
    currentProgramId = document.getElementById("program-select").value;
    var profile = findProfile(currentProfileId);
    if (profile) {
        profile.programId = currentProgramId;
        writeStorage(STORAGE_KEYS.users, profiles);
    }
    updateActiveContext();
    renderManagementControls();
    renderWorkoutCompletionControls();
    showWorkout(getProfileStartingWorkout());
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
            checkbox.setAttribute("data-workout-code", code);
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
    var workoutExercises = {};
    for (var code in workouts) {
        if (workouts.hasOwnProperty(code)) {
            workoutExercises[code] = [];
        }
    }
    var hasSelectedExercise = false;
    for (var i = 0; i < selectedIds.length; i++) {
        var id = selectedIds[i].value;
        var workoutCode = selectedIds[i].getAttribute("data-workout-code");
        if (workoutCode && workoutExercises[workoutCode].indexOf(id) === -1) {
            workoutExercises[workoutCode].push(id);
            hasSelectedExercise = true;
        }
    }
    if (!hasSelectedExercise) {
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
    updateActiveContext();
    renderManagementControls();
    renderWorkoutCompletionControls();
    showWorkout(getProfileStartingWorkout());
}

function getVisibleExercises(workout) {
    var program = findProgram(currentProgramId);
    if (!program || !program.workoutExercises) {
        return workout.exercises;
    }
    if ((workout.code === "Cardio" || workout.code === "50+") && !program.workoutExercises.hasOwnProperty(workout.code)) {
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

function getAvailableWorkoutCodes() {
    var allCodes = ["A", "B", "C"];
    var availableCodes = [];
    for (var i = 0; i < allCodes.length; i++) {
        if (workouts[allCodes[i]] && getVisibleExercises(workouts[allCodes[i]]).length) {
            availableCodes.push(allCodes[i]);
        }
    }
    return availableCodes;
}

function getLocalDateKey() {
    var date = new Date();
    var month = date.getMonth() + 1;
    var day = date.getDate();
    return date.getFullYear() + "-" + (month < 10 ? "0" : "") + month + "-" + (day < 10 ? "0" : "") + day;
}

function getLocalWeekStartKey(referenceDate) {
    var date = referenceDate || new Date();
    var monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    var month = monday.getMonth() + 1;
    var day = monday.getDate();
    return monday.getFullYear() + "-" + (month < 10 ? "0" : "") + month + "-" + (day < 10 ? "0" : "") + day;
}

function getWeeklyChecklistState(storageKey) {
    var weekStart = getLocalWeekStartKey();
    var saved = readStorage(getUserStorageKey(storageKey), null);
    if (!saved || saved.weekStart !== weekStart || !saved.days) {
        return { weekStart: weekStart, days: {} };
    }
    return saved;
}

function getCardioWeekState() {
    return getWeeklyChecklistState(STORAGE_KEYS.cardioDays);
}

function getPass50WeekState() {
    return getWeeklyChecklistState(STORAGE_KEYS.pass50Days);
}

function countCompletedWeekdays(days) {
    var count = 0;
    for (var i = 0; i < CARDIO_WEEKDAYS.length; i++) {
        if (days[i]) {
            count++;
        }
    }
    return count;
}

function renderWeekdayChecklist(containerId, idPrefix, activityName, state, onToggle) {
    var weekdays = document.getElementById(containerId);
    weekdays.innerHTML = "";
    for (var i = 0; i < CARDIO_WEEKDAYS.length; i++) {
        (function (weekdayIndex) {
            var label = document.createElement("label");
            label.className = "cardio-weekday";
            var checkbox = document.createElement("input");
            checkbox.id = idPrefix + "-" + weekdayIndex;
            checkbox.type = "checkbox";
            checkbox.checked = !!state.days[weekdayIndex];
            checkbox.setAttribute("aria-label", "Markera " + CARDIO_WEEKDAY_NAMES[weekdayIndex] + " som genomförd " + activityName);
            checkbox.onchange = function () {
                onToggle(weekdayIndex, this.checked);
            };
            label.appendChild(checkbox);
            label.appendChild(document.createTextNode(CARDIO_WEEKDAYS[weekdayIndex]));
            weekdays.appendChild(label);
        }(i));
    }
}

function renderCardioWeekTracker() {
    var tracker = document.getElementById("cardio-week-tracker");
    if (!tracker) {
        return;
    }
    var historyPanel = document.getElementById("history-panel");
    tracker.hidden = currentWorkout !== "Cardio" || (historyPanel && !historyPanel.hidden);
    if (tracker.hidden) {
        return;
    }

    var state = getCardioWeekState();
    tracker.setAttribute("data-week-start", state.weekStart);
    renderWeekdayChecklist("cardio-weekdays", "cardio-weekday", "Cardio", state, setCardioWeekdayCompleted);
}

function renderPass50WeekTracker() {
    var tracker = document.getElementById("pass-50-week-tracker");
    if (!tracker) {
        return;
    }
    var historyPanel = document.getElementById("history-panel");
    tracker.hidden = currentWorkout !== "50+" || (historyPanel && !historyPanel.hidden);
    if (tracker.hidden) {
        return;
    }

    var state = getPass50WeekState();
    tracker.setAttribute("data-week-start", state.weekStart);
    document.getElementById("pass-50-week-progress").textContent = countCompletedWeekdays(state.days) + "/" + PASS_50_WEEK_TARGET;
    renderWeekdayChecklist("pass-50-weekdays", "pass-50-weekday", "Pass 50+", state, setPass50WeekdayCompleted);
}

function refreshWeeklyTrackers() {
    var weekStart = getLocalWeekStartKey();
    var cardioTracker = document.getElementById("cardio-week-tracker");
    var pass50Tracker = document.getElementById("pass-50-week-tracker");
    if (cardioTracker && !cardioTracker.hidden && cardioTracker.getAttribute("data-week-start") !== weekStart) {
        renderCardioWeekTracker();
    }
    if (pass50Tracker && !pass50Tracker.hidden && pass50Tracker.getAttribute("data-week-start") !== weekStart) {
        renderPass50WeekTracker();
    }
}

function setCardioWeekdayCompleted(weekdayIndex, isComplete) {
    var state = getCardioWeekState();
    if (isComplete) {
        state.days[weekdayIndex] = true;
    } else {
        delete state.days[weekdayIndex];
    }
    if (!writeStorage(getUserStorageKey(STORAGE_KEYS.cardioDays), state)) {
        renderCardioWeekTracker();
        return;
    }
    var tracker = document.getElementById("cardio-week-tracker");
    if (tracker && tracker.getAttribute("data-week-start") !== state.weekStart) {
        renderCardioWeekTracker();
        return;
    }
    var checkbox = document.getElementById("cardio-weekday-" + weekdayIndex);
    if (checkbox) {
        checkbox.checked = isComplete;
    }
}

function setPass50WeekdayCompleted(weekdayIndex, isComplete) {
    var state = getPass50WeekState();
    if (isComplete) {
        state.days[weekdayIndex] = true;
    } else {
        delete state.days[weekdayIndex];
    }
    if (!writeStorage(getUserStorageKey(STORAGE_KEYS.pass50Days), state)) {
        renderPass50WeekTracker();
        return;
    }
    var tracker = document.getElementById("pass-50-week-tracker");
    if (tracker && tracker.getAttribute("data-week-start") !== state.weekStart) {
        renderPass50WeekTracker();
        return;
    }
    var checkbox = document.getElementById("pass-50-weekday-" + weekdayIndex);
    if (checkbox) {
        checkbox.checked = isComplete;
    }
    document.getElementById("pass-50-week-progress").textContent = countCompletedWeekdays(state.days) + "/" + PASS_50_WEEK_TARGET;
}

function getProfileStartingWorkout() {
    var availableCodes = getAvailableWorkoutCodes();
    var pass50IsAvailable = workouts["50+"] && getVisibleExercises(workouts["50+"]).length > 0;
    if (!availableCodes.length) {
        return pass50IsAvailable ? "50+" : (workouts.Cardio && getVisibleExercises(workouts.Cardio).length ? "Cardio" : "A");
    }
    var completionKey = getUserStorageKey(STORAGE_KEYS.completions);
    var completions = readStorage(completionKey, {}) || {};
    var today = getLocalDateKey();
    var allAvailablePassesCompleted = true;
    var allCompletionsAreFromEarlierDays = true;
    var completedToday = false;

    for (var i = 0; i < availableCodes.length; i++) {
        var completionDate = completions[availableCodes[i]];
        if (!completionDate) {
            allAvailablePassesCompleted = false;
            allCompletionsAreFromEarlierDays = false;
        } else {
            if (completionDate >= today) {
                allCompletionsAreFromEarlierDays = false;
            }
            if (completionDate === today) {
                completedToday = true;
            }
        }
    }

    if (allAvailablePassesCompleted && allCompletionsAreFromEarlierDays) {
        writeStorage(completionKey, {});
        return availableCodes[0];
    }

    var savedWorkout = readTextStorage(getUserStorageKey(STORAGE_KEYS.workout), pass50IsAvailable ? "50+" : "A");
    var savedCardioIsAvailable = savedWorkout === "Cardio" && workouts.Cardio && getVisibleExercises(workouts.Cardio).length > 0;
    var savedPass50IsAvailable = savedWorkout === "50+" && pass50IsAvailable;
    if (completedToday) {
        return savedPass50IsAvailable || savedCardioIsAvailable || availableCodes.indexOf(savedWorkout) !== -1 ? savedWorkout : (pass50IsAvailable ? "50+" : availableCodes[0]);
    }

    var latestEarlierDate = "";
    var latestEarlierIndex = -1;
    for (var j = 0; j < availableCodes.length; j++) {
        var savedCompletionDate = completions[availableCodes[j]];
        if (savedCompletionDate && savedCompletionDate < today && savedCompletionDate >= latestEarlierDate) {
            latestEarlierDate = savedCompletionDate;
            latestEarlierIndex = j;
        }
    }
    if (latestEarlierIndex !== -1) {
        return availableCodes[(latestEarlierIndex + 1) % availableCodes.length];
    }
    return savedPass50IsAvailable || savedCardioIsAvailable || availableCodes.indexOf(savedWorkout) !== -1 ? savedWorkout : (pass50IsAvailable ? "50+" : availableCodes[0]);
}

function renderWorkoutCompletionControls() {
    var codes = ["A", "B", "C"];
    var completions = readStorage(getUserStorageKey(STORAGE_KEYS.completions), {}) || {};
    document.getElementById("workout-completion-toolbar").hidden = currentWorkout === "Cardio" || currentWorkout === "50+";
    for (var i = 0; i < codes.length; i++) {
        var code = codes[i];
        var workout = workouts[code];
        var isAvailable = workout && getVisibleExercises(workout).length > 0;
        var item = document.getElementById("completion-item-" + code.toLowerCase());
        var checkbox = document.getElementById("completion-" + code.toLowerCase());
        item.hidden = !isAvailable;
        checkbox.checked = !!completions[code];
    }
}

function setWorkoutCompletion(code, isComplete) {
    var workout = workouts[code];
    if (!workout || !getVisibleExercises(workout).length) {
        renderWorkoutCompletionControls();
        return;
    }
    var key = getUserStorageKey(STORAGE_KEYS.completions);
    var completions = readStorage(key, {}) || {};
    if (isComplete) {
        completions[code] = getLocalDateKey();
    } else {
        delete completions[code];
    }
    if (!writeStorage(key, completions)) {
        renderWorkoutCompletionControls();
        return;
    }
    renderWorkoutCompletionControls();
    document.getElementById("status-message").textContent = isComplete
        ? "Pass " + code + " markerat som klart. Nästa pass väljs automatiskt när en ny dag har börjat."
        : "Markeringen för Pass " + code + " har tagits bort.";
}

function showWorkout(workoutId) {
    currentWorkout = workoutId;
    var workout = workouts[workoutId];
    if (!workout) {
        return;
    }
    writeTextStorage(getUserStorageKey(STORAGE_KEYS.workout), workoutId);
    var visibleExercises = getVisibleExercises(workout);
    document.getElementById("workout-title").textContent = "Pass " + workout.code + " – " + workout.title;
    document.getElementById("workout-description").textContent = visibleExercises.length + " övningar · Välj en övning för instruktioner";
    document.getElementById("status-message").textContent = visibleExercises.length ? "" : "Inga övningar valda i det här passet.";
    document.getElementById("exercise-list").hidden = false;
    document.getElementById("exercise-detail").hidden = true;
    document.getElementById("history-panel").hidden = true;
    renderWorkoutCompletionControls();
    renderCardioWeekTracker();
    renderPass50WeekTracker();
    document.getElementById("history-toggle-button").setAttribute("aria-pressed", "false");
    document.getElementById("history-toggle-button").textContent = "Historik";
    updateNavigation(workoutId);

    var exerciseList = document.getElementById("exercise-list");
    exerciseList.innerHTML = "";
    for (var i = 0; i < visibleExercises.length; i++) {
        exerciseList.appendChild(createExerciseCard(visibleExercises[i], i));
    }
    updateWorkoutButtons();
}

function updateWorkoutButtons() {
    var codes = WORKOUT_CODES;
    for (var i = 0; i < codes.length; i++) {
        var button = document.getElementById(getWorkoutButtonId(codes[i]));
        button.hidden = !workouts[codes[i]] || !getVisibleExercises(workouts[codes[i]]).length;
    }
}

function getWorkoutButtonId(workoutCode) {
    return "button-" + workoutCode.toLowerCase().replace(/\+/g, "-plus");
}

function updateNavigation(workoutId) {
    var codes = WORKOUT_CODES;
    for (var i = 0; i < codes.length; i++) {
        var button = document.getElementById(getWorkoutButtonId(codes[i]));
        var isActive = codes[i] === workoutId;
        button.className = isActive ? "active" : "";
        button.setAttribute("aria-pressed", isActive ? "true" : "false");
    }
}

function createExerciseCard(exercise, index) {
    var properties = exercise.properties;
    var isCardio = properties["Loggtyp"] === "cardio";
    var isTimed = properties["Loggtyp"] === "seconds";
    var card = document.createElement("button");
    card.type = "button";
    card.className = "exercise-card";
    card.setAttribute("aria-label", isCardio
        ? exercise.name + ", distans och tid, " + exercise.code + ", öppna registrering"
        : (isTimed
            ? exercise.name + ", " + getExerciseDuration(exercise) + " sekunder, " + exercise.code + ", öppna registrering"
            : exercise.name + ", " + getExerciseWeight(exercise) + " kilogram, " + exercise.code + ", öppna instruktioner"));
    card.onclick = function () { showExercise(index); };

    if (properties["Bild"]) {
        card.appendChild(createExerciseImage(exercise, "exercise-thumbnail", "Illustration av " + exercise.name));
    }
    var content = document.createElement("span");
    content.className = "exercise-card-content";
    var id = document.createElement("span");
    id.className = "exercise-id";
    id.textContent = exercise.code;
    content.appendChild(id);
    var title = document.createElement("span");
    title.className = "exercise-title";
    title.textContent = isCardio ? exercise.name : (isTimed
        ? exercise.name + " (" + getExerciseDuration(exercise) + " sek)"
        : exercise.name + " (" + getExerciseWeight(exercise) + " kg)");
    card.setAttribute("data-exercise-id", exercise.id);
    content.appendChild(title);
    if (isCardio) {
        var latestCardioEntry = getLatestCardioEntry(readStorage(getUserStorageKey(STORAGE_KEYS.history), []), exercise.id);
        appendText(content, "exercise-meta", latestCardioEntry
            ? "Senast: " + formatDistanceKm(latestCardioEntry.distanceKm) + " km · " + latestCardioEntry.duration
            : "Distans och tid registreras här");
    } else {
        var repetitions = properties["Repetitioner"] || properties["Tid"] || "";
        appendText(content, "exercise-meta", (properties["Set"] || "") + " set × " + repetitions);
    }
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
    var exerciseSides = getExerciseSides(exercise);
    currentExerciseSide = exerciseSides.length ? exerciseSides[0] : "";
    var isCardio = properties["Loggtyp"] === "cardio";
    var isTimed = properties["Loggtyp"] === "seconds";
    var detail = document.getElementById("detail-content");
    detail.innerHTML = "";

    document.getElementById("exercise-detail-title").textContent = exercise.code + " – " + exercise.name;
    if (properties["Bild"]) {
        detail.appendChild(createExerciseImage(exercise, "exercise-detail-image", "Illustration av " + exercise.name));
    }
    renderExerciseSideControls(exercise, detail);
    if (!isCardio) {
        var repetitions = properties["Repetitioner"] || properties["Tid"] || "";
        appendText(detail, "exercise-meta detail-meta", (properties["Set"] || "") + " set × " + repetitions);
    }
    appendDetailField(detail, "Muskelgrupper", properties["Muskelgrupp"]);
    appendDetailField(detail, "Vilotid", properties["Vila"]);
    appendDetailField(detail, "Instruktion", properties["Instruktion"]);
    appendDetailField(detail, "Tekniktips", properties["Teknik"]);
    document.getElementById("exercise-log-title").textContent = isCardio ? "Distans och tid" : (isTimed ? "Tid" : "Vikt");
    document.getElementById("log-exercise-button").textContent = isCardio ? "Spara Cardio i historiken" : (isTimed ? "Spara tid i historiken" : "Spara vikt i historiken");
    renderExerciseWeight(exercise);

    document.getElementById("workout-title").textContent = "Pass " + workout.code + " – " + workout.title;
    document.getElementById("workout-description").textContent = "Övning " + (index + 1) + " av " + visibleExercises.length;
    document.getElementById("exercise-list").hidden = true;
    document.getElementById("exercise-detail").hidden = false;
    renderWorkoutCompletionControls();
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

function getExerciseSides(exercise) {
    var sideText = exercise.properties["Sidor"] || "";
    if (!sideText) {
        return [];
    }
    var rawSides = sideText.split(/[\/,]/);
    var sides = [];
    for (var i = 0; i < rawSides.length; i++) {
        var side = rawSides[i].replace(/^\s+|\s+$/g, "");
        if (side) {
            sides.push(side);
        }
    }
    return sides;
}

function renderExerciseSideControls(exercise, parent) {
    var sides = getExerciseSides(exercise);
    if (sides.length < 2) {
        return;
    }
    var controls = document.createElement("section");
    controls.className = "exercise-side-controls";
    var label = document.createElement("span");
    label.className = "exercise-side-label";
    label.textContent = "Ben:";
    controls.appendChild(label);
    var status = document.createElement("span");
    status.className = "exercise-side-status";
    status.setAttribute("aria-live", "polite");
    for (var i = 0; i < sides.length; i++) {
        (function (side) {
            var button = document.createElement("button");
            button.type = "button";
            button.className = "exercise-side-button";
            button.textContent = side;
            button.setAttribute("aria-pressed", side === currentExerciseSide ? "true" : "false");
            button.onclick = function () {
                currentExerciseSide = side;
                var sideButtons = controls.querySelectorAll(".exercise-side-button");
                for (var buttonIndex = 0; buttonIndex < sideButtons.length; buttonIndex++) {
                    sideButtons[buttonIndex].setAttribute("aria-pressed", sideButtons[buttonIndex].textContent === side ? "true" : "false");
                }
                status.textContent = "Valt ben: " + side.toLowerCase() + ".";
            };
            controls.appendChild(button);
        }(sides[i]));
    }
    status.textContent = "Börja med " + currentExerciseSide.toLowerCase() + " ben.";
    controls.appendChild(status);
    parent.appendChild(controls);
}

function createExerciseImage(exercise, className, description) {
    var image = document.createElement("div");
    image.className = className;
    image.setAttribute("role", "img");
    image.setAttribute("aria-label", description);
    image.style.backgroundImage = "url('" + exercise.properties["Bild"] + "')";
    if (/\.svg(?:[?#]|$)/i.test(exercise.properties["Bild"]) || exercise.properties["Loggtyp"] === "cardio") {
        image.style.backgroundSize = "contain";
    }
    image.style.backgroundPosition = exercise.properties["Bildposition"] || "50% center";
    return image;
}

function showAdjacentExercise(direction) {
    showExercise(currentExerciseIndex + direction);
}

function getUserStorageKey(baseKey) {
    return baseKey + "-" + currentProfileId;
}

function getLatestCardioEntry(history, exerciseId) {
    var latestEntry = null;
    for (var i = 0; i < history.length; i++) {
        if (history[i].exerciseId === exerciseId && history[i].distanceKm !== undefined && (!latestEntry || history[i].date >= latestEntry.date)) {
            latestEntry = history[i];
        }
    }
    return latestEntry;
}

function formatDistanceKm(distance) {
    var value = parseFloat(distance);
    if (isNaN(value)) {
        return "0";
    }
    var formatted = Math.round(value) === value ? String(value) : value.toFixed(1);
    return formatted.replace(".", ",");
}

function renderCardioLogForm(exercise, container) {
    var history = readStorage(getUserStorageKey(STORAGE_KEYS.history), []);
    var latestEntry = getLatestCardioEntry(history, exercise.id);
    var fields = document.createElement("div");
    fields.className = "cardio-log-fields";

    var distanceLabel = document.createElement("label");
    distanceLabel.textContent = "Distans (km)";
    var distanceInput = document.createElement("input");
    distanceInput.id = "cardio-distance-input";
    distanceInput.type = "number";
    distanceInput.min = "0.5";
    distanceInput.step = "0.5";
    distanceInput.inputMode = "decimal";
    distanceInput.value = latestEntry ? latestEntry.distanceKm : "";
    distanceInput.setAttribute("aria-label", "Distans i kilometer, i steg om en halv kilometer");
    distanceLabel.appendChild(distanceInput);
    fields.appendChild(distanceLabel);

    var durationLabel = document.createElement("label");
    durationLabel.textContent = "Tid (h:mm)";
    var durationInput = document.createElement("input");
    durationInput.id = "cardio-duration-input";
    durationInput.type = "text";
    durationInput.inputMode = "numeric";
    durationInput.placeholder = "0:30";
    durationInput.value = latestEntry ? latestEntry.duration : "";
    durationInput.setAttribute("aria-label", "Träningstid i formatet timmar:minuter");
    durationLabel.appendChild(durationInput);
    fields.appendChild(durationLabel);

    container.appendChild(fields);
    document.getElementById("log-exercise-button").onclick = function () {
        saveCardioHistory(exercise, distanceInput.value, durationInput.value);
    };
}

function getLatestExerciseDuration(history, exerciseId) {
    var latestEntry = null;
    for (var i = 0; i < history.length; i++) {
        if (history[i].exerciseId === exerciseId && history[i].durationSeconds !== undefined && (!latestEntry || history[i].date >= latestEntry.date)) {
            latestEntry = history[i];
        }
    }
    return latestEntry ? latestEntry.durationSeconds : "";
}

function getExerciseDuration(exercise) {
    var savedDurations = readStorage(getUserStorageKey(STORAGE_KEYS.durations), {});
    if (savedDurations[exercise.id] !== undefined) {
        return savedDurations[exercise.id];
    }
    var history = readStorage(getUserStorageKey(STORAGE_KEYS.history), []);
    var latestDuration = getLatestExerciseDuration(history, exercise.id);
    return latestDuration !== "" ? latestDuration : (exercise.properties["Starttid"] || "30");
}

function renderExerciseDuration(exercise, container) {
    var step = parseInt(exercise.properties["Tidssteg"], 10) || 5;
    var controls = document.createElement("div");
    controls.className = "weight-control-row";

    var minusButton = document.createElement("button");
    minusButton.type = "button";
    minusButton.className = "weight-adjust-button";
    minusButton.textContent = "−";
    minusButton.setAttribute("aria-label", "Minska tiden för " + exercise.name);
    controls.appendChild(minusButton);

    var valueWrap = document.createElement("div");
    valueWrap.className = "weight-value-wrap";
    var durationInput = document.createElement("input");
    durationInput.id = "exercise-duration-input";
    durationInput.type = "number";
    durationInput.min = String(step);
    durationInput.step = String(step);
    durationInput.value = getExerciseDuration(exercise);
    durationInput.className = "weight-value-input";
    durationInput.setAttribute("aria-label", "Tid för " + exercise.name + " i sekunder");
    valueWrap.appendChild(durationInput);

    var unit = document.createElement("span");
    unit.className = "weight-unit";
    unit.textContent = "sek";
    valueWrap.appendChild(unit);
    controls.appendChild(valueWrap);

    var plusButton = document.createElement("button");
    plusButton.type = "button";
    plusButton.className = "weight-adjust-button";
    plusButton.textContent = "+";
    plusButton.setAttribute("aria-label", "Öka tiden för " + exercise.name);
    controls.appendChild(plusButton);
    container.appendChild(controls);

    minusButton.onclick = function () { adjustExerciseDuration(exercise, durationInput, -step, minusButton, step); };
    plusButton.onclick = function () { adjustExerciseDuration(exercise, durationInput, step, minusButton, step); };
    durationInput.onchange = function () {
        var duration = parseInt(durationInput.value, 10);
        if (isNaN(duration) || duration < step || duration % step !== 0) {
            duration = Math.max(step, Math.round((parseFloat(durationInput.value) || step) / step) * step);
            durationInput.value = String(duration);
        }
        saveExerciseDuration(exercise, duration);
        minusButton.disabled = duration <= step;
    };
    minusButton.disabled = parseInt(durationInput.value, 10) <= step;
    document.getElementById("log-exercise-button").onclick = function () {
        saveExerciseDurationHistory(exercise, durationInput.value, step);
    };
}

function adjustExerciseDuration(exercise, durationInput, adjustment, minusButton, step) {
    var currentDuration = parseInt(durationInput.value, 10);
    if (isNaN(currentDuration)) {
        currentDuration = parseInt(exercise.properties["Starttid"], 10) || step;
    }
    var newDuration = Math.max(step, currentDuration + adjustment);
    durationInput.value = String(newDuration);
    minusButton.disabled = newDuration <= step;
    saveExerciseDuration(exercise, newDuration);
}

function saveExerciseDuration(exercise, duration) {
    var savedDurations = readStorage(getUserStorageKey(STORAGE_KEYS.durations), {});
    savedDurations[exercise.id] = String(duration);
    writeStorage(getUserStorageKey(STORAGE_KEYS.durations), savedDurations);
    updateExerciseCardDuration(exercise, duration);
}

function updateExerciseCardDuration(exercise, duration) {
    var cards = document.querySelectorAll(".exercise-card[data-exercise-id]");
    for (var i = 0; i < cards.length; i++) {
        if (cards[i].getAttribute("data-exercise-id") === exercise.id) {
            var title = cards[i].querySelector(".exercise-title");
            if (title) {
                title.textContent = exercise.name + " (" + duration + " sek)";
            }
            cards[i].setAttribute("aria-label", exercise.name + ", " + duration + " sekunder, " + exercise.code + ", öppna registrering");
        }
    }
}

function renderExerciseWeight(exercise) {
    var weightContainer = document.getElementById("exercise-weight");
    weightContainer.innerHTML = "";
    if (exercise.properties["Loggtyp"] === "cardio") {
        renderCardioLogForm(exercise, weightContainer);
        return;
    }
    if (exercise.properties["Loggtyp"] === "seconds") {
        renderExerciseDuration(exercise, weightContainer);
        return;
    }
    var step = parseFloat(exercise.properties["Viktsteg"]) || 1;
    var barbellWeight = getBarbellWeight(exercise);
    var controls = document.createElement("div");
    controls.className = "weight-control-row";

    var minusButton = document.createElement("button");
    minusButton.type = "button";
    minusButton.className = "weight-adjust-button";
    minusButton.textContent = "−";
    minusButton.setAttribute("aria-label", "Minska vikten för " + exercise.name);
    controls.appendChild(minusButton);

    var valueWrap = document.createElement("div");
    valueWrap.className = "weight-value-wrap";
    var weightInput = document.createElement("input");
    weightInput.id = "exercise-weight-input";
    weightInput.type = "number";
    weightInput.min = "0";
    weightInput.step = barbellWeight ? "any" : String(step);
    weightInput.value = getExerciseWeight(exercise);
    weightInput.className = "weight-value-input";
    weightInput.setAttribute("aria-label", "Vikt för " + exercise.name + " i kilogram");
    valueWrap.appendChild(weightInput);
    var unit = document.createElement("span");
    unit.className = "weight-unit";
    unit.textContent = "kg";
    valueWrap.appendChild(unit);
    controls.appendChild(valueWrap);

    var plusButton = document.createElement("button");
    plusButton.type = "button";
    plusButton.className = "weight-adjust-button";
    plusButton.textContent = "+";
    plusButton.setAttribute("aria-label", "Öka vikten för " + exercise.name);
    controls.appendChild(plusButton);
    weightContainer.appendChild(controls);

    minusButton.onclick = function () { adjustExerciseWeight(exercise, weightInput, -step, minusButton); };
    plusButton.onclick = function () { adjustExerciseWeight(exercise, weightInput, step, minusButton); };
    weightInput.onchange = function () {
        var value = parseFloat(weightInput.value);
        if (isNaN(value) || value < 0) {
            value = 0;
            weightInput.value = "0";
        }
        saveExerciseWeight(exercise, String(value));
        minusButton.disabled = value <= 0;
    };
    minusButton.disabled = parseFloat(weightInput.value) <= 0;
    document.getElementById("log-exercise-button").onclick = function () {
        saveExerciseHistory(exercise, weightInput.value);
    };
}

function getExerciseWeight(exercise) {
    var savedWeights = readStorage(getUserStorageKey(STORAGE_KEYS.weights), {});
    if (savedWeights[exercise.id] !== undefined) {
        return savedWeights[exercise.id];
    }
    var history = readStorage(getUserStorageKey(STORAGE_KEYS.history), []);
    var latestWeight = getLatestExerciseWeight(history, exercise.id);
    return latestWeight !== "" ? latestWeight : (exercise.properties["Startvikt"] || "0");
}

function adjustExerciseWeight(exercise, weightInput, adjustment, minusButton) {
    var currentWeight = parseFloat(weightInput.value);
    if (isNaN(currentWeight)) {
        currentWeight = 0;
    }
    var step = parseFloat(exercise.properties["Viktsteg"]) || 1;
    var barbellWeight = getBarbellWeight(exercise);
    var newWeight;
    if (barbellWeight) {
        if (adjustment > 0) {
            if (currentWeight < barbellWeight) {
                newWeight = barbellWeight;
            } else {
                var stepsAboveBar = (currentWeight - barbellWeight) / step;
                newWeight = barbellWeight + (Math.floor(stepsAboveBar + 0.000001) + 1) * step;
            }
        } else if (currentWeight <= barbellWeight) {
            newWeight = 0;
        } else {
            var currentStep = (currentWeight - barbellWeight) / step;
            newWeight = barbellWeight + Math.max(0, Math.ceil(currentStep - 0.000001) - 1) * step;
        }
    } else {
        newWeight = Math.max(0, currentWeight + adjustment);
    }
    newWeight = Math.round(newWeight * 100) / 100;
    weightInput.value = String(newWeight);
    minusButton.disabled = newWeight <= 0;
    saveExerciseWeight(exercise, weightInput.value);
}

function getBarbellWeight(exercise) {
    var weight = parseFloat(exercise.properties["Stångvikt"]);
    return isNaN(weight) ? 0 : weight;
}

function getHistoryEntryWeight(entry) {
    if (entry.weight !== undefined && entry.weight !== null) {
        return entry.weight;
    }
    var bestWeight = "";
    if (entry.sets) {
        for (var i = 0; i < entry.sets.length; i++) {
            if (entry.sets[i].weight !== undefined && (bestWeight === "" || parseFloat(entry.sets[i].weight) > parseFloat(bestWeight))) {
                bestWeight = entry.sets[i].weight;
            }
        }
    }
    return bestWeight;
}

function getLatestExerciseWeight(history, exerciseId) {
    var latestDate = "";
    var latestWeight = "";
    for (var i = 0; i < history.length; i++) {
        if (history[i].exerciseId === exerciseId && history[i].date >= latestDate) {
            var weight = getHistoryEntryWeight(history[i]);
            if (weight !== "") {
                latestDate = history[i].date;
                latestWeight = weight;
            }
        }
    }
    return latestWeight;
}

function saveExerciseWeight(exercise, weight) {
    var savedWeights = readStorage(getUserStorageKey(STORAGE_KEYS.weights), {});
    if (weight === "") {
        delete savedWeights[exercise.id];
    } else {
        savedWeights[exercise.id] = weight;
    }
    writeStorage(getUserStorageKey(STORAGE_KEYS.weights), savedWeights);
    updateExerciseCardWeights(exercise, weight);
}

function updateExerciseCardWeights(exercise, weight) {
    var cards = document.querySelectorAll(".exercise-card[data-exercise-id]");
    for (var i = 0; i < cards.length; i++) {
        if (cards[i].getAttribute("data-exercise-id") === exercise.id) {
            var title = cards[i].querySelector(".exercise-title");
            if (title) {
                title.textContent = exercise.name + " (" + weight + " kg)";
            }
            cards[i].setAttribute("aria-label", exercise.name + ", " + weight + " kilogram, " + exercise.code + ", öppna instruktioner");
        }
    }
}

function saveExerciseHistory(exercise, weight) {
    if (weight === "") {
        document.getElementById("status-message").textContent = "Ange en vikt innan du sparar övningen i historiken.";
        return;
    }
    saveExerciseWeight(exercise, weight);
    var history = readStorage(getUserStorageKey(STORAGE_KEYS.history), []);
    var entry = {
        id: createId("history"),
        userId: currentProfileId,
        programId: currentProgramId,
        workoutId: currentWorkout,
        exerciseId: exercise.id,
        exerciseCode: exercise.code,
        exerciseName: exercise.name,
        date: new Date().toISOString(),
        weight: weight
    };
    var existingIndex = -1;
    for (var i = 0; i < history.length; i++) {
        if (history[i].exerciseId === exercise.id && history[i].workoutId === currentWorkout && formatHistoryDate(history[i].date) === formatHistoryDate(entry.date)) {
            existingIndex = i;
        }
    }
    if (existingIndex === -1) {
        history.push(entry);
    } else {
        entry.id = history[existingIndex].id;
        history[existingIndex] = entry;
    }
    if (!writeStorage(getUserStorageKey(STORAGE_KEYS.history), history)) {
        return;
    }
    document.getElementById("status-message").textContent = "Vikten har sparats i din träningshistorik.";
}

function saveExerciseDurationHistory(exercise, durationValue, step) {
    var duration = parseInt(durationValue, 10);
    if (isNaN(duration) || duration < step || duration % step !== 0) {
        document.getElementById("status-message").textContent = "Ange en tid i steg om " + step + " sekunder.";
        return;
    }
    saveExerciseDuration(exercise, duration);
    var history = readStorage(getUserStorageKey(STORAGE_KEYS.history), []);
    var entry = {
        id: createId("history"),
        userId: currentProfileId,
        programId: currentProgramId,
        workoutId: currentWorkout,
        exerciseId: exercise.id,
        exerciseCode: exercise.code,
        exerciseName: exercise.name,
        date: new Date().toISOString(),
        durationSeconds: duration
    };
    var existingIndex = -1;
    for (var i = 0; i < history.length; i++) {
        if (history[i].exerciseId === exercise.id && history[i].workoutId === currentWorkout && formatHistoryDate(history[i].date) === formatHistoryDate(entry.date)) {
            existingIndex = i;
        }
    }
    if (existingIndex === -1) {
        history.push(entry);
    } else {
        entry.id = history[existingIndex].id;
        history[existingIndex] = entry;
    }
    if (!writeStorage(getUserStorageKey(STORAGE_KEYS.history), history)) {
        return;
    }
    document.getElementById("status-message").textContent = "Planktid sparad i historiken: " + duration + " sekunder.";
}

function saveCardioHistory(exercise, distanceValue, durationValue) {
    var distance = parseFloat(distanceValue);
    if (isNaN(distance) || distance <= 0 || Math.abs(distance * 2 - Math.round(distance * 2)) > 0.0001) {
        document.getElementById("status-message").textContent = "Ange en distans över 0 km i steg om 0,5 km.";
        return;
    }
    var durationMatch = (durationValue || "").replace(/^\s+|\s+$/g, "").match(/^(\d+):([0-5]\d)$/);
    if (!durationMatch) {
        document.getElementById("status-message").textContent = "Ange tiden i formatet h:mm, till exempel 0:45 eller 1:05.";
        return;
    }

    var duration = parseInt(durationMatch[1], 10) + ":" + durationMatch[2];
    var now = new Date();
    var weekdayIndex = (now.getDay() + 6) % 7;
    var history = readStorage(getUserStorageKey(STORAGE_KEYS.history), []);
    var entry = {
        id: createId("history"),
        userId: currentProfileId,
        programId: currentProgramId,
        workoutId: currentWorkout,
        exerciseId: exercise.id,
        exerciseCode: exercise.code,
        exerciseName: exercise.name,
        date: now.toISOString(),
        weekdayIndex: weekdayIndex,
        distanceKm: distance,
        duration: duration
    };
    var existingIndex = -1;
    for (var i = 0; i < history.length; i++) {
        if (history[i].exerciseId === exercise.id && history[i].workoutId === currentWorkout && formatHistoryDate(history[i].date) === formatHistoryDate(entry.date)) {
            existingIndex = i;
        }
    }
    if (existingIndex === -1) {
        history.push(entry);
    } else {
        entry.id = history[existingIndex].id;
        history[existingIndex] = entry;
    }
    if (!writeStorage(getUserStorageKey(STORAGE_KEYS.history), history)) {
        return;
    }
    setCardioWeekdayCompleted(weekdayIndex, true);
    document.getElementById("status-message").textContent = "Cardio sparad i historiken: " + formatDistanceKm(distance) + " km på " + duration + ".";
}

function formatGlobalTimer(seconds) {
    var minutes = Math.floor(seconds / 60);
    var remainingSeconds = seconds % 60;
    return padTimeValue(minutes) + ":" + padTimeValue(remainingSeconds);
}

function formatSessionTimer(seconds) {
    var hours = Math.floor(seconds / 3600);
    var minutes = Math.floor((seconds % 3600) / 60);
    return padTimeValue(hours) + ":" + padTimeValue(minutes);
}

function padTimeValue(value) {
    return value < 10 ? "0" + value : String(value);
}

function renderLocalClock() {
    var now = new Date();
    document.getElementById("local-clock-display").textContent = padTimeValue(now.getHours()) + ":" + padTimeValue(now.getMinutes());
}

function renderGlobalTimer() {
    document.getElementById("global-timer-display").textContent = formatGlobalTimer(globalTimerElapsedSeconds);
    document.getElementById("session-clock-display").textContent = formatSessionTimer(passElapsedSeconds);
    document.getElementById("global-timer-status").textContent = globalTimerStatus;
    var toggleButton = document.getElementById("global-timer-toggle");
    var toggleLabel = globalTimerRunning ? "Pausa" : (passElapsedSeconds > 0 ? "Fortsätt" : "Starta");
    toggleButton.textContent = toggleLabel;
    toggleButton.setAttribute("aria-label", toggleLabel + " passklockan och loopklockan");
    document.getElementById("global-timer-reset").disabled = globalTimerRunning === false && passElapsedSeconds === 0 && globalTimerElapsedSeconds === 0;
}

function toggleGlobalTimer() {
    if (globalTimerRunning) {
        pauseGlobalTimer();
    } else {
        startGlobalTimer();
    }
}

function startGlobalTimer() {
    if (globalTimerRunning) {
        return;
    }
    var now = new Date().getTime();
    globalTimerRunning = true;
    globalTimerStartedAt = now - globalTimerElapsedSeconds * 1000;
    passStartedAt = now - passElapsedSeconds * 1000;
    globalTimerStatus = "Pågår";
    renderGlobalTimer();
    globalTimerInterval = window.setInterval(updateGlobalTimer, 1000);
}

function pauseGlobalTimer() {
    if (!globalTimerRunning) {
        return;
    }
    updateGlobalTimer();
    if (!globalTimerRunning) {
        return;
    }
    window.clearInterval(globalTimerInterval);
    globalTimerInterval = null;
    globalTimerRunning = false;
    globalTimerStatus = "Pausad";
    renderGlobalTimer();
}

function updateGlobalTimer() {
    if (!globalTimerRunning) {
        return;
    }
    var now = new Date().getTime();
    var loopElapsedSeconds = Math.floor((now - globalTimerStartedAt) / 1000);
    globalTimerElapsedSeconds = loopElapsedSeconds % GLOBAL_TIMER_LIMIT_SECONDS;
    passElapsedSeconds = Math.floor((now - passStartedAt) / 1000);
    renderGlobalTimer();
}

function resetGlobalTimer() {
    if (globalTimerInterval) {
        window.clearInterval(globalTimerInterval);
        globalTimerInterval = null;
    }
    globalTimerRunning = false;
    globalTimerElapsedSeconds = 0;
    globalTimerStartedAt = 0;
    passElapsedSeconds = 0;
    passStartedAt = 0;
    globalTimerStatus = "Redo";
    renderGlobalTimer();
}

function toggleHistoryPanel() {
    var panel = document.getElementById("history-panel");
    if (panel.hidden) {
        document.getElementById("exercise-list").hidden = true;
        document.getElementById("exercise-detail").hidden = true;
        panel.hidden = false;
        renderWorkoutCompletionControls();
        document.getElementById("workout-title").textContent = "Träningshistorik";
        document.getElementById("workout-description").textContent = "Din personliga utveckling";
        document.getElementById("history-toggle-button").setAttribute("aria-pressed", "true");
        document.getElementById("history-toggle-button").textContent = "Tillbaka till passet";
        renderCardioWeekTracker();
        renderPass50WeekTracker();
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
        content.textContent = "Här visas historiken när du har sparat en övning.";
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
    renderHistoryEntries(content, selectedHistory, selectedExercise);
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
    if (exercise.properties["Loggtyp"] === "cardio") {
        renderCardioHistoryChart(parent, exercise, entries);
        return;
    }
    if (exercise.properties["Loggtyp"] === "seconds") {
        renderTimedExerciseHistoryChart(parent, exercise, entries);
        return;
    }
    var weightedEntries = [];
    var maxWeight = 0;
    for (var i = 0; i < entries.length; i++) {
        var recordedWeight = parseFloat(getHistoryEntryWeight(entries[i]));
        if (!isNaN(recordedWeight)) {
            weightedEntries.push({ date: entries[i].date, weight: recordedWeight });
            maxWeight = Math.max(maxWeight, recordedWeight);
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

function renderTimedExerciseHistoryChart(parent, exercise, entries) {
    var durationEntries = [];
    var maxDuration = 0;
    for (var i = 0; i < entries.length; i++) {
        var duration = parseInt(entries[i].durationSeconds, 10);
        if (!isNaN(duration)) {
            durationEntries.push({ date: entries[i].date, duration: duration });
            maxDuration = Math.max(maxDuration, duration);
        }
    }
    var heading = document.createElement("h3");
    heading.textContent = exercise.code + " – " + exercise.name;
    parent.appendChild(heading);
    if (!durationEntries.length) {
        var noDurations = document.createElement("p");
        noDurations.textContent = "Ingen planktid har sparats ännu. Eventuella äldre viktloggar visas nedan.";
        parent.appendChild(noDurations);
        return;
    }

    var caption = document.createElement("p");
    caption.className = "chart-caption";
    caption.textContent = "Registrerad hålltid per pass (sekunder)";
    parent.appendChild(caption);

    var width = 720;
    var height = 280;
    var left = 60;
    var right = 20;
    var top = 20;
    var bottom = 52;
    var graphWidth = width - left - right;
    var graphHeight = height - top - bottom;
    var maxValue = maxDuration || 1;
    var svg = createSvgElement("svg", { viewBox: "0 0 " + width + " " + height, role: "img", "aria-label": "Utveckling av planktid i sekunder", class: "history-chart" });
    svg.appendChild(createSvgElement("line", { x1: left, y1: top, x2: left, y2: height - bottom, class: "chart-axis" }));
    svg.appendChild(createSvgElement("line", { x1: left, y1: height - bottom, x2: width - right, y2: height - bottom, class: "chart-axis" }));
    var points = [];
    for (var j = 0; j < durationEntries.length; j++) {
        var x = durationEntries.length === 1 ? left + graphWidth / 2 : left + (graphWidth * j / (durationEntries.length - 1));
        var y = top + graphHeight - (durationEntries[j].duration / maxValue) * graphHeight;
        points.push(x + "," + y);
    }
    if (points.length > 1) {
        svg.appendChild(createSvgElement("polyline", { points: points.join(" "), class: "chart-line" }));
    }
    for (var k = 0; k < durationEntries.length; k++) {
        var pointX = durationEntries.length === 1 ? left + graphWidth / 2 : left + (graphWidth * k / (durationEntries.length - 1));
        var pointY = top + graphHeight - (durationEntries[k].duration / maxValue) * graphHeight;
        svg.appendChild(createSvgElement("circle", { cx: pointX, cy: pointY, r: 6, class: "chart-point" }));
        var valueText = createSvgElement("text", { x: pointX, y: pointY - 10, "text-anchor": "middle", class: "chart-value" });
        valueText.textContent = durationEntries[k].duration + " sek";
        svg.appendChild(valueText);
        var dateText = createSvgElement("text", { x: pointX, y: height - bottom + 22, "text-anchor": "middle", class: "chart-date" });
        dateText.textContent = formatHistoryDate(durationEntries[k].date);
        svg.appendChild(dateText);
    }
    parent.appendChild(svg);
}

function renderCardioHistoryChart(parent, exercise, entries) {
    var distanceEntries = [];
    var maxDistance = 0;
    for (var i = 0; i < entries.length; i++) {
        var distance = parseFloat(entries[i].distanceKm);
        if (!isNaN(distance)) {
            distanceEntries.push({ date: entries[i].date, distance: distance });
            maxDistance = Math.max(maxDistance, distance);
        }
    }
    var heading = document.createElement("h3");
    heading.textContent = exercise.code + " – " + exercise.name;
    parent.appendChild(heading);
    if (!distanceEntries.length) {
        var noDistances = document.createElement("p");
        noDistances.textContent = "Inga Cardio-pass har sparats ännu.";
        parent.appendChild(noDistances);
        return;
    }

    var caption = document.createElement("p");
    caption.className = "chart-caption";
    caption.textContent = "Registrerad distans per Cardio-pass (km)";
    parent.appendChild(caption);

    var width = 720;
    var height = 280;
    var left = 60;
    var right = 20;
    var top = 20;
    var bottom = 52;
    var graphWidth = width - left - right;
    var graphHeight = height - top - bottom;
    var maxValue = maxDistance || 1;
    var svg = createSvgElement("svg", { viewBox: "0 0 " + width + " " + height, role: "img", "aria-label": "Distansutveckling för " + exercise.name, class: "history-chart" });
    svg.appendChild(createSvgElement("line", { x1: left, y1: top, x2: left, y2: height - bottom, class: "chart-axis" }));
    svg.appendChild(createSvgElement("line", { x1: left, y1: height - bottom, x2: width - right, y2: height - bottom, class: "chart-axis" }));
    var points = [];
    for (var j = 0; j < distanceEntries.length; j++) {
        var x = distanceEntries.length === 1 ? left + graphWidth / 2 : left + (graphWidth * j / (distanceEntries.length - 1));
        var y = top + graphHeight - (distanceEntries[j].distance / maxValue) * graphHeight;
        points.push(x + "," + y);
    }
    if (points.length > 1) {
        svg.appendChild(createSvgElement("polyline", { points: points.join(" "), class: "chart-line" }));
    }
    for (var k = 0; k < distanceEntries.length; k++) {
        var pointX = distanceEntries.length === 1 ? left + graphWidth / 2 : left + (graphWidth * k / (distanceEntries.length - 1));
        var pointY = top + graphHeight - (distanceEntries[k].distance / maxValue) * graphHeight;
        svg.appendChild(createSvgElement("circle", { cx: pointX, cy: pointY, r: 6, class: "chart-point" }));
        var valueText = createSvgElement("text", { x: pointX, y: pointY - 10, "text-anchor": "middle", class: "chart-value" });
        valueText.textContent = formatDistanceKm(distanceEntries[k].distance) + " km";
        svg.appendChild(valueText);
        var dateText = createSvgElement("text", { x: pointX, y: height - bottom + 22, "text-anchor": "middle", class: "chart-date" });
        dateText.textContent = formatHistoryDate(distanceEntries[k].date);
        svg.appendChild(dateText);
    }
    parent.appendChild(svg);
}

function renderHistoryEntries(parent, entries, exercise) {
    var heading = document.createElement("h3");
    heading.textContent = "Registrerade pass";
    parent.appendChild(heading);
    var list = document.createElement("ul");
    list.className = "history-entry-list";
    for (var i = entries.length - 1; i >= 0; i--) {
        var item = document.createElement("li");
        if (entries[i].durationSeconds !== undefined) {
            item.textContent = formatHistoryDate(entries[i].date) + " · " + entries[i].durationSeconds + " sek";
        } else if (entries[i].distanceKm !== undefined) {
            var weekdayIndex = parseInt(entries[i].weekdayIndex, 10);
            if (isNaN(weekdayIndex) || !CARDIO_WEEKDAY_NAMES[weekdayIndex]) {
                weekdayIndex = (new Date(entries[i].date).getDay() + 6) % 7;
            }
            var weekdayName = CARDIO_WEEKDAY_NAMES[weekdayIndex];
            weekdayName = weekdayName.charAt(0).toUpperCase() + weekdayName.substring(1);
            item.textContent = formatHistoryDate(entries[i].date) + " · " + weekdayName + " · " + formatDistanceKm(entries[i].distanceKm) + " km · " + entries[i].duration;
        } else if (exercise && exercise.properties["Loggtyp"] === "seconds" && entries[i].weight !== undefined) {
            item.textContent = formatHistoryDate(entries[i].date) + " · Äldre viktlogg: " + entries[i].weight + " kg";
        } else {
            var weight = getHistoryEntryWeight(entries[i]);
            if (entries[i].sets) {
                item.textContent = formatHistoryDate(entries[i].date) + " · " + entries[i].sets.length + " set · " + (weight !== "" ? weight + " kg" : "ingen vikt registrerad");
            } else {
                item.textContent = formatHistoryDate(entries[i].date) + " · " + (weight !== "" ? weight + " kg" : "ingen vikt registrerad");
            }
        }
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

function updateActiveContext() {
    var profile = findProfile(currentProfileId);
    var program = findProgram(currentProgramId);
    var modeName = currentDisplayMode === "fullscreen" ? "Helskärmsvy" : (currentDisplayMode === "tv" ? "TV-läge" : "Standardläge");
    var context = document.getElementById("active-context");
    if (!context) {
        return;
    }
    context.textContent = "Tränar: " + (profile ? profile.name : "") + " · Program: " + (program ? program.name : "") + " · Läge: " + modeName;
}

function setDisplayMode(mode, persist) {
    if (mode !== "normal" && mode !== "tv" && mode !== "fullscreen") {
        mode = "normal";
    }
    currentDisplayMode = mode;
    tvModeEnabled = mode !== "normal";
    document.body.className = tvModeEnabled ? "tv-mode" : "";
    var modeButton = document.getElementById("tv-mode-button");
    if (modeButton) {
        modeButton.setAttribute("aria-pressed", tvModeEnabled ? "true" : "false");
        modeButton.textContent = tvModeEnabled ? "Standardläge" : "TV-läge";
    }
    if (persist !== false) {
        writeTextStorage(STORAGE_KEYS.displayMode, mode);
    }
    updateActiveContext();
}

function toggleAppMenu() {
    var menu = document.getElementById("app-menu");
    var button = document.getElementById("menu-toggle-button");
    var shouldOpen = menu.hidden;
    menu.hidden = !shouldOpen;
    button.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
    button.textContent = shouldOpen ? "✕ Meny" : "☰ Meny";
}

function closeAppMenu() {
    var menu = document.getElementById("app-menu");
    var button = document.getElementById("menu-toggle-button");
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.textContent = "☰ Meny";
}

function selectWorkoutFromMenu(workoutId) {
    showWorkout(workoutId);
    closeAppMenu();
}

function toggleTvMode() {
    setDisplayMode(tvModeEnabled ? "normal" : "tv", true);
    closeAppMenu();
}

function toggleFullscreen() {
    var root = document.documentElement;
    var isFullscreen = document.fullscreenElement || document.webkitFullscreenElement;
    closeAppMenu();
    if (isFullscreen) {
        setDisplayMode("normal", true);
        if (document.exitFullscreen) {
            document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
        }
        return;
    }
    setDisplayMode("fullscreen", true);
    var request = root.requestFullscreen || root.webkitRequestFullscreen || root.webkitRequestFullScreen;
    if (!request) {
        setDisplayMode("tv", true);
        return;
    }
    try {
        var requestResult = request.call(root);
        if (requestResult && typeof requestResult.catch === "function") {
            requestResult.catch(function () {
                setDisplayMode("tv", true);
                document.getElementById("status-message").textContent = "Webbläsaren tillåter inte helskärm just nu. TV-läget är aktivt.";
            });
        }
    } catch (error) {
        setDisplayMode("tv", true);
        document.getElementById("status-message").textContent = "Webbläsaren tillåter inte helskärm just nu. TV-läget är aktivt.";
    }
}

function handleKeyboardNavigation(event) {
    var key = event.key || event.keyCode;
    if ((key === "Escape" || key === 27) && !document.getElementById("app-menu").hidden) {
        closeAppMenu();
        return;
    }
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
    if (!isFullscreen && currentDisplayMode === "fullscreen") {
        setDisplayMode("tv", true);
    }
}

loadWorkoutPlan();
