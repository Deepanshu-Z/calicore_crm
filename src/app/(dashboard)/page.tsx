import React from "react";
import { getPackages, getPaginatedStudents } from "@/lib/gym-queries";
import { AddStudentWorkspace } from "@/components/add-student-workspace";

export const dynamic = "force-dynamic";

export default async function AddStudentPage() {
  const [packages, initialStudents] = await Promise.all([
    getPackages(),
    getPaginatedStudents({ page: 1, pageSize: 10 }),
  ]);

  return (
    <AddStudentWorkspace packages={packages} initialStudents={initialStudents} />
  );
}
