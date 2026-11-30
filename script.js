// Elforium Gym - Version 1.8

var workouts = {};
var currentWorkout = "A";
var currentExerciseIndex = 0;
var profiles = [];
var savedPrograms = [];
var currentProfileId = "";
var currentProgramId = "elforium-family-program";
var currentDisplayMode = "normal";
var tvModeEnabled = false;
var globalTimerInterval = null;
var globalTimerResetTimeout = null;
var globalTimerElapsedSeconds = 0;
var globalTimerStartedAt = 0;
var globalTimerRunning = false;
var globalTimerStatus = "Redo";
var selectedHistoryExerciseId = "";

var GLOBAL_TIMER_LIMIT_SECONDS = 180;

var STORAGE_KEYS = {
    users: "elforium-gym-users",
    programs: "elforium-gym-programs",
    activeUser: "elforium-gym-active-user",
    displayMode: "elforium-gym-display-mode",
    workout: "elforium-gym-active-workout",
    completions: "elforium-gym-workout-completions",
    history: "elforium-gym-training-history",
    weights: "elforium-gym-exercise-weights"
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
        : "Vikter, historik och passmarkeringar raderas också.";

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
    var confirmation = "Ta bort användaren \"" + profile.name + "\"?\n\nAnvändarens vikter, träningshistorik och passmarkeringar raderas också.";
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
        STORAGE_KEYS.completions + "-" + profileId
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
    updateActiveContext();
    renderManagementControls();
    renderWorkoutCompletionControls();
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

function getProfileStartingWorkout() {
    var availableCodes = getAvailableWorkoutCodes();
    if (!availableCodes.length) {
        return "A";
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

    var savedWorkout = readTextStorage(getUserStorageKey(STORAGE_KEYS.workout), "A");
    if (completedToday) {
        return availableCodes.indexOf(savedWorkout) !== -1 ? savedWorkout : availableCodes[0];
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
    return availableCodes.indexOf(savedWorkout) !== -1 ? savedWorkout : availableCodes[0];
}

function renderWorkoutCompletionControls() {
    var codes = ["A", "B", "C"];
    var completions = readStorage(getUserStorageKey(STORAGE_KEYS.completions), {}) || {};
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
    card.setAttribute("aria-label", exercise.name + ", " + getExerciseWeight(exercise) + " kilogram, " + exercise.code + ", öppna instruktioner");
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
    title.textContent = exercise.name + " (" + getExerciseWeight(exercise) + " kg)";
    card.setAttribute("data-exercise-id", exercise.id);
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
    var detail = document.getElementById("detail-content");
    detail.innerHTML = "";

    document.getElementById("exercise-detail-title").textContent = exercise.code + " – " + exercise.name;
    if (properties["Bild"]) {
        detail.appendChild(createExerciseImage(exercise, "exercise-detail-image", "Illustration av " + exercise.name));
    }
    var repetitions = properties["Repetitioner"] || properties["Tid"] || "";
    appendText(detail, "exercise-meta detail-meta", (properties["Set"] || "") + " set × " + repetitions);
    appendDetailField(detail, "Muskelgrupper", properties["Muskelgrupp"]);
    appendDetailField(detail, "Vilotid", properties["Vila"]);
    appendDetailField(detail, "Instruktion", properties["Instruktion"]);
    appendDetailField(detail, "Tekniktips", properties["Teknik"]);
    renderExerciseWeight(exercise);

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

function createExerciseImage(exercise, className, description) {
    var image = document.createElement("div");
    image.className = className;
    image.setAttribute("role", "img");
    image.setAttribute("aria-label", description);
    image.style.backgroundImage = "url('" + exercise.properties["Bild"] + "')";
    image.style.backgroundPosition = exercise.properties["Bildposition"] || "50% center";
    return image;
}

function showAdjacentExercise(direction) {
    showExercise(currentExerciseIndex + direction);
}

function getUserStorageKey(baseKey) {
    return baseKey + "-" + currentProfileId;
}

function renderExerciseWeight(exercise) {
    var weightContainer = document.getElementById("exercise-weight");
    weightContainer.innerHTML = "";
    var step = parseFloat(exercise.properties["Viktsteg"]) || 1;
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
    weightInput.step = String(step);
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
    var newWeight = Math.max(0, Math.round((currentWeight + adjustment) * 100) / 100);
    weightInput.value = String(newWeight);
    minusButton.disabled = newWeight <= 0;
    saveExerciseWeight(exercise, weightInput.value);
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

function formatGlobalTimer(seconds) {
    var minutes = Math.floor(seconds / 60);
    var remainingSeconds = seconds % 60;
    return minutes + ":" + (remainingSeconds < 10 ? "0" : "") + remainingSeconds;
}

function renderGlobalTimer() {
    document.getElementById("global-timer-display").textContent = formatGlobalTimer(globalTimerElapsedSeconds);
    document.getElementById("global-timer-status").textContent = globalTimerStatus;
    var toggleButton = document.getElementById("global-timer-toggle");
    toggleButton.textContent = globalTimerRunning ? "Pausa" : "Starta";
    toggleButton.setAttribute("aria-label", globalTimerRunning ? "Pausa timern" : "Starta timern");
    toggleButton.disabled = globalTimerElapsedSeconds >= GLOBAL_TIMER_LIMIT_SECONDS;
    document.getElementById("global-timer-reset").disabled = globalTimerRunning === false && globalTimerElapsedSeconds === 0 && !globalTimerResetTimeout;
}

function toggleGlobalTimer() {
    if (globalTimerRunning) {
        pauseGlobalTimer();
    } else {
        startGlobalTimer();
    }
}

function startGlobalTimer() {
    if (globalTimerRunning || globalTimerElapsedSeconds >= GLOBAL_TIMER_LIMIT_SECONDS) {
        return;
    }
    globalTimerRunning = true;
    globalTimerStartedAt = new Date().getTime() - globalTimerElapsedSeconds * 1000;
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
    globalTimerElapsedSeconds = Math.floor((new Date().getTime() - globalTimerStartedAt) / 1000);
    globalTimerStatus = "Pausad";
    renderGlobalTimer();
}

function updateGlobalTimer() {
    if (!globalTimerRunning) {
        return;
    }
    globalTimerElapsedSeconds = Math.floor((new Date().getTime() - globalTimerStartedAt) / 1000);
    if (globalTimerElapsedSeconds >= GLOBAL_TIMER_LIMIT_SECONDS) {
        globalTimerElapsedSeconds = GLOBAL_TIMER_LIMIT_SECONDS;
        globalTimerRunning = false;
        window.clearInterval(globalTimerInterval);
        globalTimerInterval = null;
        globalTimerStatus = "Klart";
        renderGlobalTimer();
        globalTimerResetTimeout = window.setTimeout(function () {
            globalTimerResetTimeout = null;
            globalTimerElapsedSeconds = 0;
            globalTimerStatus = "Redo";
            renderGlobalTimer();
        }, 1000);
        return;
    }
    renderGlobalTimer();
}

function resetGlobalTimer() {
    if (globalTimerInterval) {
        window.clearInterval(globalTimerInterval);
        globalTimerInterval = null;
    }
    if (globalTimerResetTimeout) {
        window.clearTimeout(globalTimerResetTimeout);
        globalTimerResetTimeout = null;
    }
    globalTimerRunning = false;
    globalTimerElapsedSeconds = 0;
    globalTimerStartedAt = 0;
    globalTimerStatus = "Redo";
    renderGlobalTimer();
}

function toggleHistoryPanel() {
    var panel = document.getElementById("history-panel");
    if (panel.hidden) {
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
        content.textContent = "Här visas historiken när du har sparat en vikt för en övning.";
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

function renderHistoryEntries(parent, entries) {
    var heading = document.createElement("h3");
    heading.textContent = "Registrerade pass";
    parent.appendChild(heading);
    var list = document.createElement("ul");
    list.className = "history-entry-list";
    for (var i = entries.length - 1; i >= 0; i--) {
        var item = document.createElement("li");
        var weight = getHistoryEntryWeight(entries[i]);
        if (entries[i].sets) {
            item.textContent = formatHistoryDate(entries[i].date) + " · " + entries[i].sets.length + " set · " + (weight !== "" ? weight + " kg" : "ingen vikt registrerad");
        } else {
            item.textContent = formatHistoryDate(entries[i].date) + " · " + (weight !== "" ? weight + " kg" : "ingen vikt registrerad");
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
