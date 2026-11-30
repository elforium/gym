
// Elforium Gym - Version 1.0

var workouts = {};
var currentWorkout = "A";

// Load workout plan from Markdown file

function loadWorkoutPlan() {
    var request = new XMLHttpRequest();

    document.getElementById("status-message").textContent =
        "Laddar träningsprogram...";

    request.open("GET", "workout-plan.md", true);

    request.onreadystatechange = function () {
        if (request.readyState === 4) {
            if (request.status === 200) {
                parseWorkoutPlan(request.responseText);
                showWorkout(currentWorkout);
            } else {
                document.getElementById("status-message").textContent =
                    "Kunde inte ladda träningsprogrammet.";
            }
        }
    };

    request.send();
}

// Parse Markdown content

function parseWorkoutPlan(markdown) {
    var lines = markdown.split(/\r?\n/);
    var workout = null;
    var exercise = null;

    workouts = {};

    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();

        // Identify workout heading

        var workoutMatch = line.match(
            /^## Pass ([ABC])\s*[–-]\s*(.+)$/
        );

        if (workoutMatch) {
            workout = {
                id: workoutMatch[1],
                title: workoutMatch[2],
                exercises: []
            };

            workouts[workout.id] = workout;
            exercise = null;
            continue;
        }

        // End workout section

        if (line.indexOf("## ") === 0) {
            workout = null;
            exercise = null;
            continue;
        }

        // Identify exercise heading

        var exerciseMatch = line.match(
            /^### ([ABC]\d+)\s*[–-]\s*(.+)$/
        );

        if (exerciseMatch && workout) {
            exercise = {
                id: exerciseMatch[1],
                name: exerciseMatch[2],
                properties: {}
            };

            workout.exercises.push(exercise);
            continue;
        }

        // Read exercise properties

        if (exercise && line.indexOf("- ") === 0) {
            var separator = line.indexOf(":");

            if (separator !== -1) {
                var key = line.substring(2, separator).trim();
                var value = line.substring(separator + 1).trim();

                exercise.properties[key] = value;
            }
        }
    }
}

// Display selected workout

function showWorkout(workoutId) {
    currentWorkout = workoutId;

    var workout = workouts[workoutId];

    if (!workout) {
        return;
    }

    document.getElementById("workout-title").textContent =
        "Pass " + workout.id + " – " + workout.title;

    document.getElementById("workout-description").textContent =
        workout.exercises.length + " övningar";

    document.getElementById("status-message").textContent = "";

    updateNavigation(workoutId);

    var exerciseList = document.getElementById("exercise-list");

    exerciseList.innerHTML = "";

    for (var i = 0; i < workout.exercises.length; i++) {
        exerciseList.appendChild(
            createExerciseCard(workout.exercises[i])
        );
    }
}

// Update active navigation button

function updateNavigation(workoutId) {
    var buttons = ["A", "B", "C"];

    for (var i = 0; i < buttons.length; i++) {
        var button = document.getElementById(
            "button-" + buttons[i].toLowerCase()
        );

        button.className =
            buttons[i] === workoutId ? "active" : "";
    }
}

// Create an exercise card

function createExerciseCard(exercise) {
    var properties = exercise.properties;

    var card = document.createElement("article");
    card.className = "exercise-card";

    var title = document.createElement("h3");
    title.className = "exercise-title";

    var id = document.createElement("span");
    id.className = "exercise-id";
    id.textContent = exercise.id;

    title.appendChild(id);
    title.appendChild(
        document.createTextNode(exercise.name)
    );

    card.appendChild(title);

    // Sets, repetitions and rest

    var repetitions =
        properties["Repetitioner"] ||
        properties["Tid"] ||
        "";

    var meta =
        properties["Set"] + " × " + repetitions;

    if (properties["Vila"]) {
        meta += " · Vila " + properties["Vila"];
    }

    appendText(card, "exercise-meta", meta);

    // Muscle groups

    appendText(
        card,
        "exercise-muscles",
        properties["Muskelgrupp"]
    );

    // Exercise instructions

    appendText(
        card,
        "exercise-instruction",
        properties["Instruktion"]
    );

    // Technique

    if (properties["Teknik"]) {
        appendText(
            card,
            "exercise-technique",
            "Teknik: " + properties["Teknik"]
        );
    }

    return card;
}

// Helper function for text elements

function appendText(parent, className, text) {
    if (!text) {
        return;
    }

    var element = document.createElement("div");

    element.className = className;
    element.textContent = text;

    parent.appendChild(element);
}

// Initialize website

loadWorkoutPlan();

