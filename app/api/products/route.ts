export async function GET() {
  const data = [{ id: 1, name: "iMac" }];
  return Response.json({ data });
}
