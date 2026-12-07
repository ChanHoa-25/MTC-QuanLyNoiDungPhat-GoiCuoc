export interface UserLog {
  id: string;
  actor: string | null;
  actionTime: string;
  functionName: string;
  oldContent: string | null;
  newContent: string | null;
}
