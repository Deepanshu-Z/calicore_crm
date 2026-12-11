import { getPackages } from "@/lib/gym-queries";
import { getStudentAnalytics, parseAnalyticsFilters } from "@/lib/student-insights";
import { StudentAnalyticsWorkspace } from "@/components/student-analytics-workspace";

export const dynamic = "force-dynamic";

export default async function StudentAnalyticsPage() {
  // Default view: the current year, every student.
  const filters = parseAnalyticsFilters(new URLSearchParams());
  const [initialData, packages] = await Promise.all([getStudentAnalytics(filters), getPackages()]);

  return <StudentAnalyticsWorkspace initialData={initialData} packages={packages} />;
}
