export type RadioStation = {
  name: string;
  description: string;
  streamUrl: string;
  enabled: boolean;
};

export type RadioSettings = RadioStation & { revision: number };
