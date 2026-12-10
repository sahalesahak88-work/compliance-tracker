import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { canDeleteRecords } from "@/lib/permissions";
import { getCategoryById, deleteCategory } from "@/lib/models";

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = requireUser(req, canDeleteRecords);
  if (auth instanceof NextResponse) return auth;
  const { clinic } = auth;

  const { id } = await params;
  const category = getCategoryById(id);
  if (!category || category.clinicId !== clinic.id) {
    return NextResponse.json({ error: "Category not found." }, { status: 404 });
  }

  deleteCategory(id);
  return NextResponse.json({ success: true });
}
