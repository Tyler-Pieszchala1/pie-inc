try {
  var savedTheme = localStorage.getItem("launch-theme");
  document.documentElement.dataset.theme = savedTheme === "light" ? "light" : "dark";
  var hash = (location.hash || "").replace(/^#/, "");
  document.documentElement.dataset.room = hash === "rockets" || hash === "grades" || hash === "converter" ? hash : "home";
  localStorage.removeItem("pie-room");
} catch (error) {
  document.documentElement.dataset.theme = "dark";
  document.documentElement.dataset.room = "home";
}
