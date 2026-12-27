try {
  var savedTheme = localStorage.getItem("launch-theme");
  document.documentElement.dataset.theme = savedTheme === "light" ? "light" : "dark";
  var hash = (location.hash || "").replace(/^#/, "");
  var schoolTab = "grades";
  if (hash === "study") schoolTab = "study";
  else if (hash === "school" && localStorage.getItem("pie-school-tab") === "study") schoolTab = "study";
  document.documentElement.dataset.schoolTab = schoolTab;
  document.documentElement.dataset.room = hash === "grades" || hash === "study" || hash === "school"
    ? "school"
    : hash === "rockets" || hash === "converter" ? hash : "home";
  localStorage.removeItem("pie-room");
} catch (error) {
  document.documentElement.dataset.theme = "dark";
  document.documentElement.dataset.room = "home";
  document.documentElement.dataset.schoolTab = "grades";
}
