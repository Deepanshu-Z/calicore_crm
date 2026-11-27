import React from "react";
import { getPackages, getStudentsDataByExpiry } from "@/lib/gym-queries";
import { StudentsDataWorkspace } from "@/components/students-data-workspace";

export const dynamic = "force-dynamic";

export default async function StudentsDataPage() {
  const [initialData, packages] = await Promise.all([
    getStudentsDataByExpiry(),
    getPackages(),
  ]);

  return <StudentsDataWorkspace initialData={initialData} packages={packages} />;
}
