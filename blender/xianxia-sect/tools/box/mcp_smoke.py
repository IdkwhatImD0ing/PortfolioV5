"""Check the link to the Blender on the rented box, the way Claude uses it (tools/box/mcp_up.sh opens it).

    C:/Users/Bill/AppData/Roaming/uv/tools/blender-mcp/Scripts/python.exe tools/box/mcp_smoke.py

Starts the installed blender-mcp server with the blender-cloud settings, asks which machine answered, and
checks that the tools that would start a Blender on this PC are blocked. Exits 1 if either is wrong.
"""
import asyncio
import json
import os
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ENV = dict(os.environ, BLENDER_MCP_HOST='127.0.0.1', BLENDER_MCP_PORT=os.environ.get('SECT_MCP_PORT', '9877'),
           BLENDER_PATH='C:/no-local-blender/use-the-cloud-box.exe')
LOOK = ('import bpy, platform\n'
        'result = {"os": platform.system(), "blender": bpy.app.version_string, "file": bpy.data.filepath,\n'
        '          "objects": len(bpy.data.objects), "background": bpy.app.background}')


def text(res):
    return '\n'.join(getattr(c, 'text', '') for c in res.content)


async def main():
    exe = os.path.expanduser('~/.local/bin/blender-mcp.exe')
    async with stdio_client(StdioServerParameters(command=exe, args=[], env=ENV)) as (r, w):
        async with ClientSession(r, w) as s:
            await s.initialize()
            res = await s.call_tool('execute_blender_code', {'code': LOOK})
            if res.isError:
                print('NO LINK:', text(res))
                return 1
            got = json.loads(text(res))['result']
            print('answered by', got)
            local = await s.call_tool('execute_blender_code_for_cli', {'blend_file': 'x.blend', 'code': 'result={}'})
            blocked = local.isError and 'not found' in text(local)
            print('local Blender tools blocked:', blocked)
            return 0 if got['os'] == 'Linux' and blocked else 1

sys.exit(asyncio.run(main()))
