// Elforium Gym - Version 1.1

var workouts = {};
var currentWorkout = "A";
var currentExerciseIndex = 0;

// Storage keys are reserved for future individual profiles and training logs.
var STORAGE_KEYS = {
    users: "elforium-gym-users",
    programs: "elforium-gym-programs",
    history: "elforium-gym-history"
};

function loadWorkoutPlan() {
    var request = new XMLHttpRequest();
    document.getElementById("status-message").textContent = "Laddar träningsprogram...";
    request.open("GET", "workout-plan.md", true);
    request.onreadystatechange = function () {
        if (request.readyState === 4) {
            if (request.status === 200) {
                parseWorkoutPlan(request.responseText);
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

function showWorkout(workoutId) {
    currentWorkout = workoutId;
    var workout = workouts[workoutId];
    if (!workout) {
        return;
    }

    document.getElementById("workout-title").textContent = "Pass " + workout.code + " – " + workout.title;
    document.getElementById("workout-description").textContent = workout.exercises.length + " övningar · Välj en övning för instruktioner";
    document.getElementById("status-message").textContent = "";
    document.getElementById("exercise-list").hidden = false;
    document.getElementById("exercise-detail").hidden = true;
    updateNavigation(workoutId);

    var exerciseList = document.getElementById("exercise-list");
    exerciseList.innerHTML = "";
    for (var i = 0; i < workout.exercises.length; i++) {
        exerciseList.appendChild(createExerciseCard(workout.exercises[i], i));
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

    var id = document.createElement("span");
    id.className = "exercise-id";
    id.textContent = exercise.code;
    card.appendChild(id);

    var title = document.createElement("span");
    title.className = "exercise-title";
    title.textContent = exercise.name;
    card.appendChild(title);

    var repetitions = properties["Repetitioner"] || properties["Tid"] || "";
    var meta = (properties["Set"] || "") + " set × " + repetitions;
    appendText(card, "exercise-meta", meta);
    return card;
}

function showExercise(index) {
    var workout = workouts[currentWorkout];
    if (!workout || index < 0 || index >= workout.exercises.length) {
        return;
    }

    currentExerciseIndex = index;
    var exercise = workout.exercises[index];
    var properties = exercise.properties;
    var detail = document.getElementById("detail-content");
    detail.innerHTML = "";

    var heading = document.createElement("h3");
    heading.className = "detail-title";
    heading.textContent = exercise.code + " – " + exercise.name;
    detail.appendChild(heading);

    var repetitions = properties["Repetitioner"] || properties["Tid"] || "";
    appendText(detail, "exercise-meta detail-meta", (properties["Set"] || "") + " set × " + repetitions);
    appendDetailField(detail, "Muskelgrupper", properties["Muskelgrupp"]);
    appendDetailField(detail, "Vilotid", properties["Vila"]);
    appendDetailField(detail, "Instruktion", properties["Instruktion"]);
    appendDetailField(detail, "Tekniktips", properties["Teknik"]);

    document.getElementById("workout-title").textContent = "Pass " + workout.code + " – " + workout.title;
    document.getElementById("workout-description").textContent = "Övning " + (index + 1) + " av " + workout.exercises.length;
    document.getElementById("exercise-list").hidden = true;
    document.getElementById("exercise-detail").hidden = false;
    document.getElementById("detail-position").textContent = (index + 1) + " / " + workout.exercises.length;
    document.getElementById("previous-button").disabled = index === 0;
    document.getElementById("next-button").disabled = index === workout.exercises.length - 1;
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

function appendText(parent, className, text) {
    if (!text) {
        return;
    }
    var element = document.createElement("span");
    element.className = className;
    element.textContent = text;
    parent.appendChild(element);
}

loadWorkoutPlan();
