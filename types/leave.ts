export interface LeaveBalance {
  name: string;
  available: number;
  used: number;
  unit: string;
}

export interface LeaveRequest {
  type: string;
  from: string;
  to: string;
  status: string;
}

export interface LeaveData {
  balances: LeaveBalance[];
  requests: LeaveRequest[];
}
