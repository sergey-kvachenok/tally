// Generated from the functions the signed-in client may execute in the replayed migrations.
// Never edit by hand.

export const CLIENT_RPC = {
  ApplyCommands: {
    name: 'apply_commands',
    args: { commands: 'commands' },
  },
  RegisterDevice: {
    name: 'register_device',
    args: { deviceId: 'device_id', settings: 'settings' },
  },
} as const;
