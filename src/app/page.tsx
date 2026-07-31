import { Fragment } from "react";

const Page = async () => {
  return (
    <Fragment>
      <div className="flex flex-col items-center justify-center min-h-screen py-2">
        <h1 className="text-4xl font-bold">Welcome to Next.js!</h1>
        <p className="mt-4 text-lg text-gray-600">
          This is a sample page using Prisma and PostgreSQL.
        </p>
      </div>
    </Fragment>
  );
};
export default Page;
