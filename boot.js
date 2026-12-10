try {
  var savedTheme = localStorage.getItem("launch-theme");
  document.documentElement.dataset.theme = savedTheme === "light" ? "light" : "dark";
  var savedRoom = localStorage.getItem("pie-room");
  document.documentElement.dataset.room = savedRoom === "rockets" || savedRoom === "grades" ? savedRoom : "home";
} catch (error) {
  document.documentElement.dataset.theme = "dark";
  document.documentElement.dataset.room = "home";
}
