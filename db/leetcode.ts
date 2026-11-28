const LEETCODE_GRAPHQL_URL = "https://leetcode.com/graphql";
const LEETCODE_TIMEOUT_MS = 10_000;

type GraphQLError = { message?: string };
type GraphQLResponse<T> = { data?: T; errors?: GraphQLError[] };

type LeetCodeSubmission = {
  id: string;
  title: string;
  titleSlug: string;
  timestamp: string;
};

type LeetCodeProfileResponse = {
  matchedUser: null | {
    username: string;
    profile: null | { realName: string | null; ranking: number | null };
    submitStats: null | {
      acSubmissionNum: Array<{ difficulty: string; count: number }>;
    };
  };
  recentAcSubmissionList: LeetCodeSubmission[];
};

export type SyncedLeetCodeSubmission = LeetCodeSubmission & {
  difficulty: "Easy" | "Medium" | "Hard" | "Unknown";
  createdAt: string;
};

export type LeetCodeSyncResult = {
  username: string;
  realName: string | null;
  ranking: number | null;
  solvedCount: number;
  submissions: SyncedLeetCodeSubmission[];
};

async function queryLeetCode<T>(query: string, variables?: Record<string, string>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(LEETCODE_GRAPHQL_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Referer: "https://leetcode.com/",
        "User-Agent": "CodeCrew/1.0",
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(LEETCODE_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new Error("LeetCode took too long to respond. Please try syncing again.");
    }
    throw new Error("Could not reach LeetCode. Please try again shortly.");
  }

  if (response.status === 429) {
    throw new Error("LeetCode is temporarily rate-limiting requests. Please try again in a minute.");
  }
  if (!response.ok) {
    throw new Error(`LeetCode returned an unexpected response (${response.status}).`);
  }

  const payload = (await response.json()) as GraphQLResponse<T>;
  if (payload.errors?.length) {
    throw new Error(payload.errors[0]?.message || "LeetCode could not process the profile request.");
  }
  if (!payload.data) throw new Error("LeetCode returned an empty response.");
  return payload.data;
}

async function getDifficulties(submissions: LeetCodeSubmission[]) {
  const uniqueSlugs = [...new Set(submissions.map((submission) => submission.titleSlug))]
    .filter((slug) => /^[a-z0-9-]+$/.test(slug));
  if (!uniqueSlugs.length) return new Map<string, SyncedLeetCodeSubmission["difficulty"]>();

  const fields = uniqueSlugs
    .map((slug, index) => `p${index}: question(titleSlug: ${JSON.stringify(slug)}) { difficulty }`)
    .join("\n");

  try {
    const result = await queryLeetCode<Record<string, null | { difficulty?: string }>>(
      `query CodeCrewDifficultyLookup { ${fields} }`,
    );
    return new Map(uniqueSlugs.map((slug, index) => {
      const difficulty = result[`p${index}`]?.difficulty;
      const normalized = difficulty === "Easy" || difficulty === "Medium" || difficulty === "Hard" ? difficulty : "Unknown";
      return [slug, normalized] as const;
    }));
  } catch {
    return new Map(uniqueSlugs.map((slug) => [slug, "Unknown"] as const));
  }
}

export async function getPublicLeetCodeActivity(rawUsername: string): Promise<LeetCodeSyncResult> {
  const username = rawUsername.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_-]{1,50}$/.test(username)) {
    throw new Error("Enter a valid LeetCode username.");
  }

  const data = await queryLeetCode<LeetCodeProfileResponse>(
    `query CodeCrewUserSync($username: String!) {
      matchedUser(username: $username) {
        username
        profile { realName ranking }
        submitStats { acSubmissionNum { difficulty count } }
      }
      recentAcSubmissionList(username: $username, limit: 20) {
        id
        title
        titleSlug
        timestamp
      }
    }`,
    { username },
  );

  if (!data.matchedUser) throw new Error(`No public LeetCode profile was found for “${username}”.`);
  const difficulties = await getDifficulties(data.recentAcSubmissionList ?? []);
  const submissions = (data.recentAcSubmissionList ?? []).flatMap((submission) => {
    const timestamp = Number(submission.timestamp);
    if (!Number.isFinite(timestamp) || timestamp <= 0) return [];
    return [{ ...submission, difficulty: difficulties.get(submission.titleSlug) ?? "Unknown", createdAt: new Date(timestamp * 1000).toISOString() }];
  });
  const solvedCount = data.matchedUser.submitStats?.acSubmissionNum.find((item) => item.difficulty === "All")?.count ?? 0;

  return {
    username: data.matchedUser.username,
    realName: data.matchedUser.profile?.realName ?? null,
    ranking: data.matchedUser.profile?.ranking ?? null,
    solvedCount,
    submissions,
  };
}
