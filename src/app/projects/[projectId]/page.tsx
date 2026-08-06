interface Props {
  params: Promise<{
    projectId: string;
  }>;
}
const Page = async ({ params }: Props) => {
  const { projectId } = await params;
  return (
    <div className="flex flex-col items-center justify-center min-h-screen py-8 gap-12">
      <div className="flex flex-col items-center gap-4">
        <h1 className="text-4xl font-bold mb-4">Project ID: {projectId}</h1>
      </div>
    </div>
  );
};
export default Page;
