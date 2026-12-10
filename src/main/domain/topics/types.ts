// types.ts – The saved shape of a topic (topics.json), e.g. "Dezimalzahlen" in Mathe or "Unité 2" in Französisch.
export type TopicStatus = 'active' | 'done';

export type TopicProps = {
  id: string;
  subject: string;
  name: string;
  status: TopicStatus;
  created: string;
  // Made when material was approved (Claude suggested the name). Cleared once the kid decides about the topic.
  fromMaterial?: boolean;
  // Merged into this topic: kept only so old ids lead there.
  mergedInto?: string;
};

// Who makes a topic: the kid on the topic page, the kid in the goal form, or the approval of material.
export type TopicOrigin = 'kid' | 'goal' | 'material';
