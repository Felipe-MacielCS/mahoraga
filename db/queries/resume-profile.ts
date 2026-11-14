import "server-only";
import type { ResumeProfile } from "@/lib/resume/profile";
import type { Tx } from "../client";
import { listEducation, listExperience, listProjects } from "./entries";
import { getProfile } from "./profile";
import { listSkills } from "./skills";
import { listCourses } from "./transcript";
import { users } from "../schema";

// The whole profile of the signed-in user, in display order, for building and
// checking a resume (feature 003). Runs in the caller's withRls transaction,
// reusing feature 002's list queries so the order matches the profile pages.

export async function loadProfileForResume(tx: Tx): Promise<ResumeProfile> {
  const [flags] = await tx.select({ setupComplete: users.profileSetupComplete }).from(users);
  const contact = await getProfile(tx);
  const experience = await listExperience(tx);
  const projects = await listProjects(tx);
  const education = await listEducation(tx);
  const courses = await listCourses(tx);
  const skills = await listSkills(tx);
  const skillIdByName = new Map(skills.map((skill) => [skill.name, skill.id]));

  return {
    setupComplete: flags?.setupComplete ?? false,
    contact: contact && {
      fullName: contact.fullName,
      preferredName: contact.preferredName,
      contactEmail: contact.contactEmail,
      phone: contact.phone,
      linkedinUrl: contact.linkedinUrl,
      githubUrl: contact.githubUrl,
      websiteUrl: contact.websiteUrl,
    },
    experience: experience.map((entry) => ({
      id: entry.id,
      title: entry.title,
      organization: entry.organization,
      roleType: entry.roleType,
      startMonth: entry.startMonth,
      endMonth: entry.endMonth,
      isCurrent: entry.isCurrent,
      accomplishments: entry.accomplishments,
    })),
    projects: projects.map((entry) => ({
      id: entry.id,
      name: entry.name,
      role: entry.role,
      startMonth: entry.startMonth,
      endMonth: entry.endMonth,
      url: entry.url,
      accomplishments: entry.accomplishments,
      skillIds: entry.skills.map((name) => skillIdByName.get(name)).filter((id): id is string => !!id),
    })),
    education: education.map((entry) => ({
      id: entry.id,
      school: entry.school,
      credential: entry.credential,
      fieldOfStudy: entry.fieldOfStudy,
      startMonth: entry.startMonth,
      endMonth: entry.endMonth,
      gpa: entry.gpa,
      gpaScale: entry.gpaScale,
      honors: entry.honors,
      courses: courses
        .filter((course) => course.educationId === entry.id)
        .map((course) => ({ id: course.id, title: course.title, term: course.term })),
    })),
    skills: skills.map((skill) => ({ id: skill.id, name: skill.name, category: skill.category })),
  };
}
