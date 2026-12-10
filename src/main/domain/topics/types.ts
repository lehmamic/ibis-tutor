export type TopicStatus = 'active' | 'done';

export type TopicProps = {
  id: string;
  subject: string;
  name: string;
  status: TopicStatus;
  created: string;
  fromMaterial?: boolean;
  objectives?: string[];
  // Why keep merged topics: ids that jobs, practices or sessions still hold must lead to the topic that took over.
  mergedInto?: string;
};

export type TopicOrigin = 'kid' | 'goal' | 'material';
