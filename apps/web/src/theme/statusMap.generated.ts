// GENERATED from docs/design/03-design-system.md section 2.2 by scripts. Do not edit by hand.
import type { StatusColour } from './tokens';

export interface StatusDef {
  colour: StatusColour;
  icon: string;
}

export const STATUS_MAP = {
  enquiry: {
    draft: {
      colour: 'grey',
      icon: 'EditOutlined',
    },
    scheduled: {
      colour: 'grey',
      icon: 'ScheduleOutlined',
    },
    posted: {
      colour: 'blue',
      icon: 'SendOutlined',
    },
    quoting: {
      colour: 'indigo',
      icon: 'MessageOutlined',
    },
    paused: {
      colour: 'grey',
      icon: 'PauseCircleOutlined',
    },
    under_evaluation: {
      colour: 'indigo',
      icon: 'FileSearchOutlined',
    },
    rate_sent: {
      colour: 'green',
      icon: 'FileDoneOutlined',
    },
    rate_not_updated: {
      colour: 'red',
      icon: 'ExclamationCircleOutlined',
    },
    converted: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    closed_won: {
      colour: 'green',
      icon: 'TrophyOutlined',
    },
    closed_lost: {
      colour: 'grey',
      icon: 'CloseCircleOutlined',
    },
    closed_no_response: {
      colour: 'grey',
      icon: 'MinusCircleOutlined',
    },
    expired: {
      colour: 'grey',
      icon: 'FieldTimeOutlined',
    },
    cancelled: {
      colour: 'grey',
      icon: 'StopOutlined',
    },
  },
  placement: {
    draft: {
      colour: 'grey',
      icon: 'EditOutlined',
    },
    posted: {
      colour: 'blue',
      icon: 'SendOutlined',
    },
    quotes_received: {
      colour: 'indigo',
      icon: 'InboxOutlined',
    },
    vendor_selected: {
      colour: 'indigo',
      icon: 'UserAddOutlined',
    },
    partially_placed: {
      colour: 'amber',
      icon: 'PieChartOutlined',
    },
    fully_placed: {
      colour: 'green',
      icon: 'CarOutlined',
    },
    completed: {
      colour: 'green',
      icon: 'FlagOutlined',
    },
    failed: {
      colour: 'red',
      icon: 'CloseCircleOutlined',
    },
    cancelled: {
      colour: 'grey',
      icon: 'StopOutlined',
    },
    overdue: {
      colour: 'red',
      icon: 'WarningOutlined',
    },
  },
  allocation_line: {
    pending: {
      colour: 'grey',
      icon: 'HourglassOutlined',
    },
    selected: {
      colour: 'amber',
      icon: 'FormOutlined',
    },
    confirmed: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    completed: {
      colour: 'green',
      icon: 'FlagOutlined',
    },
    backed_out: {
      colour: 'red',
      icon: 'RollbackOutlined',
    },
    cancelled: {
      colour: 'grey',
      icon: 'StopOutlined',
    },
  },
  quote: {
    submitted: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    withdrawn: {
      colour: 'grey',
      icon: 'RollbackOutlined',
    },
    declined: {
      colour: 'grey',
      icon: 'CloseOutlined',
    },
    selected: {
      colour: 'green',
      icon: 'StarFilled',
    },
    not_selected: {
      colour: 'grey',
      icon: 'MinusCircleOutlined',
    },
    expired: {
      colour: 'grey',
      icon: 'FieldTimeOutlined',
    },
    late: {
      colour: 'amber',
      icon: 'ClockCircleOutlined',
    },
    revised: {
      colour: 'indigo',
      icon: 'EditOutlined',
    },
    not_sent_phone: {
      colour: 'amber',
      icon: 'DisconnectOutlined',
    },
  },
  vendor_contact: {
    sent: {
      colour: 'grey',
      icon: 'SendOutlined',
    },
    delivered: {
      colour: 'grey',
      icon: 'CheckOutlined',
    },
    seen: {
      colour: 'blue',
      icon: 'EyeOutlined',
    },
    called: {
      colour: 'blue',
      icon: 'PhoneOutlined',
    },
    quoted: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    declined: {
      colour: 'grey',
      icon: 'CloseOutlined',
    },
    not_reachable: {
      colour: 'red',
      icon: 'StopOutlined',
    },
  },
  vendor: {
    pending_approval: {
      colour: 'amber',
      icon: 'ClockCircleOutlined',
    },
    active: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    inactive: {
      colour: 'grey',
      icon: 'MinusCircleOutlined',
    },
    suspended: {
      colour: 'orange',
      icon: 'PauseCircleOutlined',
    },
    blacklisted: {
      colour: 'darkred',
      icon: 'StopOutlined',
    },
  },
  vendor_app_status: {
    not_invited: {
      colour: 'grey',
      icon: 'MinusCircleOutlined',
    },
    invited: {
      colour: 'blue',
      icon: 'SendOutlined',
    },
    installed: {
      colour: 'indigo',
      icon: 'MobileOutlined',
    },
    active: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
  },
  fleet_vehicle: {
    available: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    on_trip: {
      colour: 'blue',
      icon: 'CarOutlined',
    },
    maintenance: {
      colour: 'amber',
      icon: 'ToolOutlined',
    },
  },
  partner_vehicle: {
    free: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    not_available: {
      colour: 'grey',
      icon: 'MinusCircleOutlined',
    },
    pending_verification: {
      colour: 'amber',
      icon: 'ClockCircleOutlined',
    },
  },
  task: {
    open: {
      colour: 'blue',
      icon: 'BellOutlined',
    },
    acknowledged: {
      colour: 'indigo',
      icon: 'SyncOutlined',
    },
    paused: {
      colour: 'grey',
      icon: 'PauseCircleOutlined',
    },
    completed: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    cancelled: {
      colour: 'grey',
      icon: 'StopOutlined',
    },
  },
  task_timer_chip: {
    on_track: {
      colour: 'green',
      icon: 'ClockCircleOutlined',
    },
    due_soon: {
      colour: 'amber',
      icon: 'FieldTimeOutlined',
    },
    overdue: {
      colour: 'red',
      icon: 'WarningOutlined',
    },
  },
  task_flag: {
    needs_reassignment: {
      colour: 'orange',
      icon: 'UserSwitchOutlined',
    },
  },
  escalation_level: {
    l0: {
      colour: 'grey',
      icon: 'MinusCircleOutlined',
    },
    l1: {
      colour: 'yellow',
      icon: 'WarningOutlined',
    },
    l2: {
      colour: 'orange',
      icon: 'AlertOutlined',
    },
    l3: {
      colour: 'red',
      icon: 'ExclamationCircleFilled',
    },
    l4: {
      colour: 'darkred',
      icon: 'ThunderboltFilled',
    },
  },
  email_thread: {
    new: {
      colour: 'blue',
      icon: 'MailOutlined',
    },
    in_progress: {
      colour: 'indigo',
      icon: 'EditOutlined',
    },
    replied: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    closed: {
      colour: 'grey',
      icon: 'InboxOutlined',
    },
    reply_overdue: {
      colour: 'red',
      icon: 'WarningOutlined',
    },
    urgent: {
      colour: 'orange',
      icon: 'FireOutlined',
    },
  },
  whatsapp_conversation: {
    new: {
      colour: 'blue',
      icon: 'MessageOutlined',
    },
    assigned: {
      colour: 'indigo',
      icon: 'UserSwitchOutlined',
    },
    replied: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    resolved: {
      colour: 'grey',
      icon: 'CheckOutlined',
    },
  },
  message_delivery: {
    queued: {
      colour: 'grey',
      icon: 'ClockCircleOutlined',
    },
    sent: {
      colour: 'grey',
      icon: 'CheckOutlined',
    },
    delivered: {
      colour: 'blue',
      icon: 'CheckOutlined',
    },
    read: {
      colour: 'teal',
      icon: 'EyeOutlined',
    },
    failed: {
      colour: 'red',
      icon: 'CloseCircleOutlined',
    },
    suppressed: {
      colour: 'grey',
      icon: 'NotificationOutlined',
    },
    sms_fallback: {
      colour: 'amber',
      icon: 'MessageOutlined',
    },
    not_reached: {
      colour: 'red',
      icon: 'StopOutlined',
    },
  },
  blacklist_entry: {
    requested: {
      colour: 'amber',
      icon: 'FormOutlined',
    },
    approved_scheduled: {
      colour: 'indigo',
      icon: 'CalendarOutlined',
    },
    active_blacklist: {
      colour: 'darkred',
      icon: 'StopOutlined',
    },
    active_suspension: {
      colour: 'orange',
      icon: 'PauseCircleOutlined',
    },
    reinstatement_requested: {
      colour: 'amber',
      icon: 'RedoOutlined',
    },
    reinstated: {
      colour: 'green',
      icon: 'RedoOutlined',
    },
    rejected: {
      colour: 'grey',
      icon: 'CloseCircleOutlined',
    },
    expired: {
      colour: 'grey',
      icon: 'FieldTimeOutlined',
    },
  },
  approval_request: {
    pending: {
      colour: 'amber',
      icon: 'ClockCircleOutlined',
    },
    approved: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    rejected: {
      colour: 'red',
      icon: 'CloseCircleOutlined',
    },
    cancelled: {
      colour: 'grey',
      icon: 'StopOutlined',
    },
  },
  follow_up_promise: {
    open: {
      colour: 'blue',
      icon: 'ClockCircleOutlined',
    },
    done: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    missed: {
      colour: 'red',
      icon: 'WarningOutlined',
    },
    cancelled: {
      colour: 'grey',
      icon: 'StopOutlined',
    },
  },
  whatsapp_template: {
    draft: {
      colour: 'grey',
      icon: 'EditOutlined',
    },
    pending: {
      colour: 'amber',
      icon: 'ClockCircleOutlined',
    },
    approved: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    rejected: {
      colour: 'red',
      icon: 'CloseCircleOutlined',
    },
    paused: {
      colour: 'orange',
      icon: 'PauseCircleOutlined',
    },
    disabled: {
      colour: 'grey',
      icon: 'MinusCircleOutlined',
    },
  },
  import_sync_job: {
    uploaded: {
      colour: 'grey',
      icon: 'UploadOutlined',
    },
    validated: {
      colour: 'blue',
      icon: 'FileSearchOutlined',
    },
    approved: {
      colour: 'indigo',
      icon: 'CheckOutlined',
    },
    committed: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    failed: {
      colour: 'red',
      icon: 'CloseCircleOutlined',
    },
    rejected: {
      colour: 'grey',
      icon: 'StopOutlined',
    },
    partial: {
      colour: 'amber',
      icon: 'PieChartOutlined',
    },
  },
  quote_link_token: {
    issued: {
      colour: 'blue',
      icon: 'LinkOutlined',
    },
    consumed: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    revoked: {
      colour: 'grey',
      icon: 'StopOutlined',
    },
    expired: {
      colour: 'grey',
      icon: 'FieldTimeOutlined',
    },
  },
  user: {
    active: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    locked: {
      colour: 'red',
      icon: 'LockOutlined',
    },
    disabled: {
      colour: 'grey',
      icon: 'MinusCircleOutlined',
    },
  },
  employee: {
    active: {
      colour: 'green',
      icon: 'CheckCircleOutlined',
    },
    on_leave: {
      colour: 'indigo',
      icon: 'CalendarOutlined',
    },
    inactive: {
      colour: 'grey',
      icon: 'MinusCircleOutlined',
    },
    exited: {
      colour: 'grey',
      icon: 'LogoutOutlined',
    },
  },
} as const satisfies Record<string, Record<string, { colour: StatusColour; icon: string }>>;

export type StatusEntity = keyof typeof STATUS_MAP;
