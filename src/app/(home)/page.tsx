"use client";

import Image from "next/image";

import { ProjectForm } from "@/modules/home/ui/components/project-form";
import { ProjectsList } from "@/modules/home/ui/components/projects-list";
import { useI18n } from "@/lib/i18n/i18n-context";

const Page = () => {
  const { t } = useI18n();

  return (
    <div className="flex flex-col max-w-5xl mx-auto w-full">
      <section className="space-y-6 py-[16vh] 2xl:py-48">
        <div className="flex flex-col items-center">
          <Image
            src="/logo.svg"
            alt="SparkSite"
            width={50}
            height={50}
            className="hidden md:block"
            suppressHydrationWarning
          />
        </div>
        <h1 className="text-2xl md:text-5xl font-bold text-center">
          {t("home.heroTitle")}
        </h1>
        <p className="text-lg md:text-xl text-muted-foreground text-center">
          {t("home.heroSubtitle")}
        </p>
        <div className="max-w-3xl mx-auto w-full">
          <ProjectForm />
        </div>
      </section>
      <ProjectsList />
    </div>
  );
};
export default Page;
