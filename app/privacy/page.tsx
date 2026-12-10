import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy notice · Compliance Tracker",
};

// Plain-language privacy notice written for the UAE Personal Data
// Protection Law (Federal Decree-Law No. 45 of 2021). The operator of
// each deployment should fill in its own legal name, contact and
// hosting region (see docs/privacy-and-hosting.md).
export default function PrivacyPage() {
  const contact = process.env.PRIVACY_CONTACT_EMAIL;
  const region = process.env.HOSTING_REGION;

  return (
    <div className="min-h-screen bg-paper px-6 py-12 sm:py-16">
      <article className="max-w-2xl mx-auto text-[14px] text-ink-soft leading-relaxed space-y-6">
        <header>
          <p className="text-[13px] text-ink-faint mb-2">
            <Link href="/" className="hover:text-ink">
              Compliance Tracker
            </Link>
          </p>
          <h1 className="text-[24px] font-semibold text-ink tracking-[-0.015em]">Privacy notice</h1>
        </header>

        <section className="space-y-2">
          <h2 className="text-[15px] font-semibold text-ink">What we store</h2>
          <p>
            Clinic name and regulator, team members&apos; names, emails and roles, and the licenses, permits and
            staff credentials you add: names, numbers, dates, notes and any documents you attach. We use this only
            to track expiry dates and send renewal reminders.
          </p>
          <p>
            This app is not for patient data. Do not enter patient names, Emirates ID numbers, medical records or
            other health information in any field or attachment.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[15px] font-semibold text-ink">Document scanning</h2>
          <p>
            Scanning is off until a clinic owner or admin turns it on in Settings. When it is on, &ldquo;Upload to
            auto-fill&rdquo; sends the uploaded file to the Google Gemini API on a paid plan, which does not use the
            file to train its models. Google processes it outside the UAE. The app keeps the file only if you
            attach it to the item.
          </p>
          <p>
            Upload only license certificates. Do not upload Emirates ID, passport copies or anything with patient
            information.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[15px] font-semibold text-ink">Where data is kept</h2>
          <p>
            {region
              ? `The app and its database are hosted in ${region}.`
              : "The hosting region for this installation has not been set yet."}{" "}
            Reminder emails are sent through Resend.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[15px] font-semibold text-ink">Your rights</h2>
          <p>
            Under the UAE Personal Data Protection Law you can ask to see, correct or delete your personal data,
            and object to its processing. Owners can delete items and team members in the app at any time.
            {contact ? (
              <>
                {" "}
                For anything else, email{" "}
                <a href={`mailto:${contact}`} className="text-brand hover:underline">
                  {contact}
                </a>
                .
              </>
            ) : (
              " For anything else, contact your clinic's account owner."
            )}
          </p>
        </section>
      </article>
    </div>
  );
}
