import { useEffect } from "react";
import { useAppStore } from "@/lib/store";
import { Layout } from "@/components/Layout";
import { Dashboard } from "@/pages/Dashboard";
import { Findings } from "@/pages/Findings";
import { Activity } from "@/pages/Activity";
import { Settings } from "@/pages/Settings";
import { Rules } from "@/pages/Rules";
import { getFindings, getActivity, getStats, getRules } from "@/lib/api";

function PageRouter() {
  const page = useAppStore((s) => s.page);

  switch (page) {
    case "dashboard":
      return <Dashboard />;
    case "findings":
      return <Findings />;
    case "activity":
      return <Activity />;
    case "settings":
      return <Settings />;
    case "rules":
      return <Rules />;
    default:
      return <Dashboard />;
  }
}

export function App() {
  const setFindings = useAppStore((s) => s.setFindings);
  const setActivity = useAppStore((s) => s.setActivity);
  const setStats = useAppStore((s) => s.setStats);
  const setRules = useAppStore((s) => s.setRules);

  useEffect(() => {
    async function loadData() {
      try {
        const [findings, activity, stats, rules] = await Promise.all([
          getFindings(),
          getActivity(),
          getStats(),
          getRules(),
        ]);
        setFindings(findings);
        setActivity(activity);
        setStats(stats);
        setRules(rules);
      } catch {
        // Data will load when backend is available
      }
    }
    loadData();
  }, [setFindings, setActivity, setStats, setRules]);

  return (
    <Layout>
      <PageRouter />
    </Layout>
  );
}
