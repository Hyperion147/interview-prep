"use server";

import { redirect } from "next/navigation";
import { captureEnquiry } from "@/lib/crm/intake";
import { createClient } from "@/lib/supabase/server";
import { enquirySchema } from "@/lib/validation/leads";

export async function submitEnquiry(form: FormData) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user?.email) redirect("/auth/login?next=/enquire");
    const name = String(form.get("name") ?? "").trim();
    const phone = String(form.get("phone") ?? "").trim();
    const destination = String(form.get("destination") ?? "").trim();
    const parsed = enquirySchema.safeParse({
        fullName: name,
        phone,
        destination,
        email: user.email,
        source: "website",
    });
    if (!parsed.success || !parsed.data.destination)
        redirect("/enquire?result=invalid");
    await captureEnquiry(parsed.data);
    redirect("/enquire?result=sent");
}
