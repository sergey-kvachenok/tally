/** The server's functions the sync calls, with the names of their arguments. */
export const CLIENT_RPC = {
  ApplyCommands: { name: 'apply_commands', args: { commands: 'commands' } },
  RegisterDevice: {
    name: 'register_device',
    args: { deviceId: 'device_id', settings: 'settings' },
  },
} as const;
