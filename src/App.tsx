import "./App.css";
import { DashboardProvider } from "./dashboard/DashboardContext";
import { DashboardShell } from "./dashboard/DashboardShell";

function App() {
  return (
    <DashboardProvider>
      <DashboardShell />
    </DashboardProvider>
  );
}

export default App;
