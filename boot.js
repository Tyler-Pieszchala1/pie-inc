try {
  var savedTheme = localStorage.getItem("launch-theme");
  document.documentElement.dataset.theme = savedTheme === "light" ? "light" : "dark";
  document.documentElement.dataset.room = "home";
  localStorage.removeItem("pie-room");
} catch (error) {
  document.documentElement.dataset.theme = "dark";
  document.documentElement.dataset.room = "home";
}
